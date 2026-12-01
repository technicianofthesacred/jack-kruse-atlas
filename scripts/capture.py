#!/usr/bin/env python3
"""Capture public, timestamped English captions for an explicit list of video IDs.

Requires Python 3 and yt-dlp on PATH. Review the output before adding it to the archive.

    python3 scripts/capture.py --output ../videos.json XAES7WtI-s0 q7GCQuufzxg
"""
import argparse
import json
import re
import subprocess
import tempfile
from pathlib import Path

CHANNEL_ID = "UCeq8mYXlZx5ybMdHyeVQq3A"


def speech_cues(track, duration):
    cues = []
    for event in track["events"]:
        text = "".join(part["utf8"] for part in event.get("segs", [])).strip()
        if not text or not any(ch.isalpha() for ch in text):
            continue
        if re.fullmatch(r"\[[^]]+\]", text):
            continue
        start = event["tStartMs"] / 1000
        end = min(duration, (event["tStartMs"] + event["dDurationMs"]) / 1000)
        cues.append({"start": start, "end": end, "text": text})
    # A rolling line often remains on screen after the next line starts.
    for current, following in zip(cues, cues[1:]):
        current["end"] = min(current["end"], following["start"])
    if not cues or any(not 0 <= cue["start"] < cue["end"] <= duration for cue in cues):
        raise ValueError("Caption track has missing speech or inconsistent timings")
    return cues


def capture(video_id, scratch, channel_id=CHANNEL_ID):
    url = f"https://www.youtube.com/watch?v={video_id}"
    subprocess.run([
        "yt-dlp", "--ignore-config", "--no-cache-dir", "--no-playlist",
        "--skip-download", "--write-info-json", "--write-subs", "--write-auto-subs",
        "--sub-langs", "en,en-orig,en-US,en-GB", "--sub-format", "json3",
        "--output", "%(id)s.%(ext)s", "--", url
    ], cwd=scratch, check=True)
    info = json.loads((scratch / f"{video_id}.info.json").read_text())
    if info["id"] != video_id or info["channel_id"] != channel_id:
        raise ValueError(f"{video_id} does not match the selected channel")

    # Prefer English captions supplied by the uploader to automatic recognition.
    manual = info.get("subtitles") or {}
    languages = [key for key in ("en", "en-US", "en-GB") if key in manual]
    if "en-orig" in (info.get("automatic_captions") or {}):
        languages.append("en-orig")
    for language in languages:
        path = scratch / f"{video_id}.{language}.json3"
        if path.is_file():
            track = json.loads(path.read_text())
            kind = "auto-generated" if language == "en-orig" else "uploader-provided"
            return {
                "id": video_id, "title": info["title"], "channel": info["channel"],
                "channelId": info["channel_id"], "channelUrl": info["channel_url"], "url": url,
                "duration": info["duration"],
                "method": f"YouTube {kind} English captions ({language} JSON3)",
                "segments": speech_cues(track, info["duration"]),
            }
    raise ValueError(f"{video_id} has no usable source English caption track")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="+", help="11-character YouTube video IDs")
    parser.add_argument("--output", type=Path, required=True, help="Output JSON array for this batch")
    parser.add_argument("--channel-id", default=CHANNEL_ID, help="Expected uploader channel ID, defaults to Jack Kruse’s channel")
    args = parser.parse_args()
    if any(not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id) for video_id in args.ids):
        parser.error("Supply 11-character YouTube video IDs")
    try:
        with tempfile.TemporaryDirectory() as directory:
            batch = [capture(video_id, Path(directory), args.channel_id) for video_id in dict.fromkeys(args.ids)]
        # Replace an existing batch only after every requested source passed.
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8",
                                         dir=args.output.parent, delete=False) as output:
            json.dump(batch, output, indent=2, ensure_ascii=False)
            output.write("\n")
        Path(output.name).replace(args.output)
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"Capture failed: {exc}\n")


if __name__ == "__main__":
    main()
