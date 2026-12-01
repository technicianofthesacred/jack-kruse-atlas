# Dr. Jack Kruse Video Atlas

[Explore the atlas](https://technicianofthesacred.github.io/jack-kruse-atlas/) · [Browse and search the recordings](https://technicianofthesacred.github.io/jack-kruse-atlas/#videos)

Pick a concept to see how the speakers use it, jump to the passage on YouTube, and follow the sources for a deeper read. For example, an automatic caption renders an essay title as “brain got 11.” The atlas identifies the essay as *Brain Gut 11*, links Kruse’s text, and lets you hear the reference at 3:15. [Explore Brain Gut 11](https://technicianofthesacred.github.io/jack-kruse-atlas/#concept/brain-gut-11) · [Hear the passage](https://www.youtube.com/watch?v=XAES7WtI-s0&t=195s)

## Recordings

The starting collection comes from [Jack Kruse’s YouTube channel](https://www.youtube.com/@jackkruse4366). [Welcome to JackKruse.com](https://www.youtube.com/watch?v=XAES7WtI-s0) and [Getting Started](https://www.youtube.com/watch?v=ucebefPfnNw) are two closely overlapping versions of his website orientation. Each has its own timestamps. [P. Escott’s testimonial](https://www.youtube.com/watch?v=q7GCQuufzxg&t=39s) points listeners to Kruse’s 2017 Vermont talk.

The interview collection follows Kruse onto other channels. The [interview selection](INTERVIEWS.md) gives the six recordings, their observed view counts, and how they were found. The source record for each video credits its uploader and identifies how its timing was obtained. The public interview pages contain timestamped editorial study notes. The full guest transcripts can be searched in the local research edition.

## Reading the graph

A passage connects an idea to a specific interval in a recording. Each connection between two ideas includes an editorial explanation and the passages behind it. A named work links to the work the speakers mention. A background source is an editor’s addition for readers who want a definition, experiment, or historical context. Medical statements in the recordings remain attributed to the conversation. The source notes describe what individual studies investigated.

Caption text preserves transcription errors. Captions in multi-person conversations may omit speaker labels. Timestamped study notes use editorial paraphrases. The transcript uses the source’s fractional timestamp. The YouTube button opens at the preceding whole second so the beginning of the cue is audible.

## Build and extend

The repository stores four kinds of records under [records](records). Videos contain timed cues, passages identify cited intervals, concepts explain terms or named works, and references identify further reading. Each JSON record has an accompanying Atelier sidecar that declares its identity and relationships. The [project configuration](atelier.project.json) makes these records the input to [MNSTRY Atelier](https://github.com/MNSTRY/atelier).

With Node 22.18 or later in the 22.x line, npm, and Python 3:

```sh
npm ci
npm run build
npm start
```

Open [the local atlas](http://127.0.0.1:4190). The compiler validates source times, referenced records, and evidence for both ends of each published concept connection. It exports [the portable graph](site/graph.json), [the explorer index](site/data.json), and individually loadable transcript files.

To load complete interview transcripts into a local copy, build the site and run the command below with your normalized capture files. Open the resulting `build/kruse-atlas.html` directly, or serve the folder as shown below. It checks that published links still land on the same source cues.

```sh
node scripts/local-edition.mjs /path/to/captures/*.normalized.json
python3 -m http.server 4191 --bind 127.0.0.1 --directory build/local-edition
```

To add a recording, install yt-dlp, capture its timed English captions and register its participants. For a guest appearance, pass the actual uploader’s channel ID to the capture command. A repeat import preserves existing editorial metadata and flags changed captions for review.

```sh
python3 scripts/capture.py --output /tmp/kruse-capture.json XAES7WtI-s0
node scripts/add-video.mjs /tmp/kruse-capture.json XAES7WtI-s0 "Jack Kruse"
```

For a recording without captions, run whisper.cpp on the matching YouTube edition of the audio. Its JSON output uses millisecond offsets. Import that file with the model name you actually used. Different edits and podcast advertisements can shift the timestamps.

```sh
whisper-cli -m /path/to/ggml-small.bin -f episode.wav -l en -oj -of /tmp/episode
python3 scripts/import-whisper.py records/videos/oK9_j6fa2P4.json /tmp/episode.json --model "Whisper small" --output /tmp/oK9_j6fa2P4.normalized.json
```

Use the [low-cost extraction workflow](MODEL.md) to propose concepts. Verify the surrounding cues, add a passage using the exact start and end of the supporting cues, and link it to its video and concepts in its sidecar. Use existing concept IDs when a second conversation discusses the same idea. Rebuild and commit the records and generated site together. The Pages workflow rebuilds the same revision before publication.

The [transcript tool research](RESEARCH.md) documents recent maintenance and the tradeoffs between downloading captions and generating them from audio.
