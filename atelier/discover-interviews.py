"""Rebuild timestamped research candidates from locally normalized English captions."""
import bisect
import collections
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "collections/kruse"
OUT = ROOT / "discovery"
# These patterns find observations, never identify papers or assert relationships.
REFERENCE = re.compile(r"\b(?:stud(?:y|ies)|(?:research|scientific|published|peer.reviewed) papers?|(?:a|the|this|that|his|her|their|my) paper|(?:published|reported) in|researchers? (?:found|showed)|clinical trials?|nobel prize)\b", re.I)
ATTRIBUTION = re.compile(
    r"\b(?:discover(?:ed|er|y of)|invent(?:ed|or of)|(?:coined|identified|isolated|pioneered|demonstrated) (?:the|a|this)|"
    r"(?:his|her|their|whose) (?:research|discovery|experiment)|(?:guy|woman|man|scientist|researcher|physicist|doctor|biologist|chemist) "
    r"(?:called|named|who)|(?:first|original) (?:scientist|researcher|experiment|investigator)|(?:stood|stands) up and (?:says|said))\b", re.I)
GENERIC = {"conventional", "detrimental", "educational", "natural", "original", "mental", "collateral"}
NAME = re.compile(r"\b(?:Dr\.|Doctor|Professor)\s+([A-Z][a-z]{2,}\s+[A-Z][a-z]{2,})\b")
# Productive technical constructions supplement the seed vocabulary with terms actually attested here.
PHRASE = re.compile(r"\b((?:[a-z]+(?:ic|al|tic|oid|ular|genic|netic|ular|ary|onic|otic|idal)|quantum|electron|proton|cell|spike|light|solar|retinal|magnetic|cold|heat|energy|immune|insulin|dopamine|leptin)\s+(?:effect|field|system|theory|radiation|chain|spectrum|signaling|pathway|cycle|receptor|protein|resonance|potential|mechanism|frequency|response)s?)\b", re.I)


def window(video, cues, i, j, context=1):
    return dict(videoId=video, start=cues[i]["start"], end=cues[j]["end"],
                excerpt=" ".join(c["text"] for c in cues[max(0, i-context):min(len(cues),j+1+context)]))


def scan():
    vocab = {}
    for row in (OUT / "terms.tsv").read_text().splitlines():
        if not row or row.startswith("#"):
            continue
        kind,title,*aliases = row.split("\t")
        for label in [title, *(aliases[0].split("|") if aliases else [])]:
            vocab[label.casefold()] = (kind,title)
    pattern = re.compile(r"(?<!\w)(?:" + "|".join(re.escape(s) for s in sorted(vocab,key=len,reverse=True)) + r")(?!\w)", re.I)
    matches = collections.defaultdict(dict)
    leads = []
    videos = json.loads((ROOT/"index.json").read_text())["videos"]
    count = 0
    for video in videos:
        vid = video["id"]
        cues = json.loads((ROOT/video["transcript"]).read_text())
        assert len(cues) == video["cueCount"]
        count += len(cues)
        parts, offsets, size = [], [], 0
        for i, cue in enumerate(cues):
            gap = " | " if i and cue["start"] - cues[i-1]["end"] > 2 else " "
            text = cue["text"].replace(">>", " ").strip()
            parts.append(gap); size += len(gap); offsets.append(size)
            parts.append(text); size += len(text)
        speech = "".join(parts)
        for rule in [pattern,NAME,PHRASE,REFERENCE,ATTRIBUTION]:
            for m in rule.finditer(speech):
                a,b=m.span(1 if rule in (NAME,PHRASE) else 0)
                i,j = bisect.bisect_right(offsets,a)-1,bisect.bisect_right(offsets,b-1)-1
                lead = rule in (REFERENCE,ATTRIBUTION)
                hit = window(vid,cues,i,j, context=3 if lead else 1)
                if lead:
                    kind = "reference" if rule is REFERENCE else "attribution"
                    if leads and leads[-1]["videoId"]==vid and leads[-1]["kind"]==kind and hit["start"]-leads[-1]["start"]<12:
                        continue
                    leads.append({**hit,"kind":kind,"signal":m.group(),"status":"unresolved"})
                    continue
                term = speech[a:b]
                if rule is pattern or term.casefold() in vocab:
                    key = vocab[term.casefold()]
                elif rule is NAME:
                    key = ("person",term)
                else:
                    if term.split()[0].lower() in GENERIC:
                        continue
                    singular = term.casefold().removesuffix("s")
                    key = vocab.get(singular, ("concept", singular.capitalize()))
                matches[key][vid,i,j]=hit
    candidates=[]
    for (kind,title),hits in matches.items():
        grouped=collections.defaultdict(list)
        for hit in hits.values(): grouped[hit["videoId"]].append(hit)
        for items in grouped.values(): items.sort(key=lambda h:h["start"])
        # Round-robin so a frequently used term in one recording cannot hide other sources.
        sample=[items[n] for n in range(8) for items in grouped.values() if n<len(items)][:8]
        candidates.append(dict(id=re.sub(r"[^a-z0-9]+","-",title.lower()).strip("-"),title=title,
                               kind=kind,status="candidate",mentionCount=len(hits),mentions=sample))
    candidates.sort(key=lambda c:(-c["mentionCount"], c["title"]))
    for lead in leads:
        candidate_id = f"{lead['kind']}-{lead['videoId']}-{round(lead['start']*1000)}"
        snippet = lead["excerpt"]
        index = snippet.casefold().find(lead["signal"].casefold())
        cue_label = snippet[max(index,0):].split()[:11]
        candidates.append(dict(id=candidate_id, title=" ".join(cue_label)+"…",
            kind=lead["kind"], status="unresolved", mentionCount=1,
            mentions=[{k:lead[k] for k in ("videoId","start","end","excerpt")}]))
    assert len({c["id"] for c in candidates})==len(candidates)
    (OUT/"candidates.json").write_text(json.dumps(dict(coverage=dict(videos=len(videos),cues=count),
        candidates=candidates),ensure_ascii=False,separators=(",",":"))+"\n")
    (OUT/"unresolved.json").write_text(json.dumps(leads,ensure_ascii=False,separators=(",",":"))+"\n")
    print(f"{len(videos)} recordings, {count} cues, {len(candidates)-len(leads)} named candidates, {len(leads)} unresolved leads")


if __name__=="__main__":
    scan()
