"""Prepare Terra extraction batches, attach reviewed source moments, or rank cited clips."""
import argparse
import json
import os
from pathlib import Path
import re
import tempfile
import time
from urllib.request import Request, urlopen

COLLECTION = Path(__file__).resolve().parents[1] / "collections" / "kruse"


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False, encoding="utf-8") as temp:
        json.dump(obj, temp, ensure_ascii=False)
        temp.write("\n")
    os.replace(temp.name, path)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def excerpts(index, tracks):
    for topic in index["concepts"]:
        passages = {}
        for m in topic["moments"]:
            cues = tracks[m["videoId"]]
            lines = [s["text"] for s in cues if m["start"] <= s["start"] < m["end"]]
            passages[m["id"]] = {**m, "text": " ".join(lines)}
        yield topic, passages


def prepare(args, index, tracks):
    if args.curated:
        save(args.out, {c["id"]: {"title": c["title"], "passages": p} for c, p in excerpts(index, tracks)})
        return
    if args.batch_size < 1:
        raise ValueError("Use a positive batch size")
    catalog = {c["id"]: c["title"] for c in index["concepts"]}
    batches = []
    for video_id, cues in tracks.items():
        for start in range(0, len(cues), args.batch_size):
            rows = [{"cue": i, **cue} for i, cue in enumerate(cues[start:start+args.batch_size], start+1)]
            batches.append({"videoId":video_id, "firstCue":start+1, "cues":rows})
    save(args.out, {"model":"gpt-6.1-terra","instructions":
        "Use only cues from this batch. Identify explicitly discussed concepts or named works. "
        "Return videoId, conceptId (existing where possible), proposedTitle, firstCue, lastCue, "
        "an exact anchor from the first cue, and a brief attributed note. Flag uncertain names for review.",
        "concepts":catalog,"batches":batches})


def apply(args, index, tracks):
    concepts = {c["id"]: c for c in index["concepts"]}
    for row in read(args.review):
        if row.get("approved") is not True:
            continue
        concept = concepts[row["conceptId"]]
        video_id = row["videoId"]
        first, last = row["firstCue"], row["lastCue"]
        cues = tracks[video_id]
        if not (type(first) is int and type(last) is int and 1 <= first <= last <= len(cues)):
            raise ValueError("Invalid cue range")
        source = cues[first-1]
        if not row["anchor"].strip() or row["anchor"] not in source["text"] or not row["note"].strip():
            raise ValueError("Missing or unmatched anchor, or empty editorial note")
        key = row["passageId"]
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", key):
            raise ValueError("Invalid passage ID")
        moment = {"id":key,"videoId":video_id,"start":source["start"],"end":cues[last-1]["end"],"note":row["note"]}
        for c in concepts.values():
            for old in c["moments"]:
                if old["id"] == key and old != moment:
                    raise ValueError("Passage ID already describes a different moment: " + key)
        if moment not in concept["moments"]:
            concept["moments"].append(moment)
    save(args.collection / "index.json", index)


def ask(state, questions):
    data = json.dumps({"model":"jev-latest","state":state,"questions":questions}).encode()
    req = Request("https://api.typesafe.ai/v1/systemone", data=data, headers={
        "Authorization":"Bearer " + os.environ["TYPESAFE_API_KEY"], "Content-Type":"application/json"})
    with urlopen(req, timeout=60) as res:
        return json.load(res)


def rank(args, index, tracks):
    started = time.monotonic()
    entries = []
    for topic, passages in excerpts(index, tracks):
        start = time.monotonic()
        ids = list(passages)
        scores = dict.fromkeys(ids, 0.0)
        picks = []
        if len(ids) > 1:
            for order in (ids, list(reversed(ids))):
                options = {str(i):passages[k]["text"] for i,k in enumerate(order,1)}
                res = ask({"topic":topic["title"],"passages":options},{"best":{"type":"choice",
                    "instructions":"Pick the clearest explanation for a first-time listener. Prefer a definition or function over a mention.",
                    "criteria":{k:"Passage "+k for k in options}}})
                best = res["answers"]["best"]
                picks.append(order[int(best["choice"])-1])
                for i,k in enumerate(order,1):
                    scores[k] += best["probabilities"][str(i)]
        key = max(ids, key=scores.get)
        m = passages[key]
        res = ask({"topic":topic["title"],"excerpt":m["text"]},{"adequate":{"type":"noul","instructions":
            "Does this clip give a self-contained explanation of what the topic is or does? A name or recommendation alone is insufficient."}})
        adequacy = res["answers"]["adequate"]["noul"]
        entries.append({"conceptId":topic["id"],"videoId":m["videoId"],"start":m["start"],"passageId":key,
            "model":res["model"],"adequacy":adequacy,"orderPicks":picks,"seconds":round(time.monotonic()-start,3),
            "note":"Start here for an explanation in the recording." if adequacy >= .75 else
            "Hear the topic in context. The concept entry supplies the explanation."})
    save(args.out, {"entries":entries,"seconds":round(time.monotonic()-started,3),"method":"Two orderings plus separate adequacy judgment, pending editorial review."})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--collection", type=Path, default=COLLECTION)
    commands = parser.add_subparsers(dest="command", required=True)
    q = commands.add_parser("prepare")
    q.add_argument("--out", required=True, type=Path)
    q.add_argument("--batch-size", type=int, default=80)
    q.add_argument("--curated", action="store_true")
    a = commands.add_parser("apply")
    a.add_argument("review", type=Path)
    r = commands.add_parser("rank")
    r.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    index = read(args.collection / "index.json")
    tracks = {v["id"]:read(args.collection / v["transcript"]) for v in index["videos"]}
    {"prepare":prepare,"apply":apply,"rank":rank}[args.command](args,index,tracks)


if __name__ == "__main__":
    main()
