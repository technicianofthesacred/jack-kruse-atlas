#!/usr/bin/env python3
"""Turn whisper.cpp's completed JSON from the same YouTube edition into a local research track."""
import argparse
import json
import re
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("video", type=Path, help="Public records/videos/<id>.json for this recording")
parser.add_argument("whisper", type=Path, help="whisper-cli --output-json result")
parser.add_argument("--model", required=True, help="Name of the model used for transcription")
parser.add_argument("--output", type=Path, required=True)
args = parser.parse_args()
source = json.loads(args.video.read_text())
report = json.loads(args.whisper.read_text())
cues = []
for item in report["transcription"]:
    text = item["text"].strip()
    start = item["offsets"]["from"] / 1000
    end = min(source["duration"], item["offsets"]["to"] / 1000)
    if not any(c.isalpha() for c in text) or re.fullmatch(r"\[[^\]]+\]|\([^()]+\)", text):
        continue
    if not 0 <= start < end or (cues and start < cues[-1]["start"]):
        parser.error("Unexpected cue timing. Verify that the input matches the YouTube edition.")
    cues.append({"start": start, "end": end, "text": text})
if not cues:
    parser.error("No speech cues found in the Whisper report")
track = {k:source[k] for k in ("id","title","channel","channelId","channelUrl","url","duration")}
track.update(method=f"Local English speech recognition (whisper.cpp, {args.model}); estimated timings", segments=cues)
with args.output.open("x", encoding="utf-8") as file:
    json.dump(track, file, ensure_ascii=False, indent=2)
    file.write("\n")
print(f"Wrote {len(cues)} timed speech cues to {args.output}")
