# Extend the interview graph

Prepare all nine transcripts for a Terra extraction run with the editor command below. The queue keeps source order and one-based cue numbers inside each recording. Use one batch per model request, with the shared instructions and vocabulary. The editor runs locally. The beta does not need model credentials to serve a graph.

```sh
python3 atelier/interview-editor.py prepare --out build/interview-queue.json
python3 atelier/interview-editor.py prepare --curated --out build/reviewed-excerpts.json
```

Check every proposed label and claim against the recording. In the review file, retain approved rows in a JSON array. Include `approved: true`, `videoId`, `conceptId`, `firstCue`, `lastCue`, `anchor`, `passageId` and `note`. The anchor must match text in the first cue. Use an existing concept ID and a stable lowercase passage ID. For a new concept, create its definition, reading references and evidence in the upstream Atelier archive and refresh the collection first.

```sh
python3 atelier/interview-editor.py apply build/review.json
node atelier/interviews.mjs
```

The apply command adds approved moments to the collection snapshot atomically. Repeating an identical review preserves a single association. Carry accepted changes into the upstream archive before replacing the snapshot with a new upstream export.

To propose a new fan order, supply the existing TypeSafe key through your environment and run the command below. It sends only the curated excerpts to the official TypeSafe endpoint, measures elapsed time, reverses the candidate order for a second comparison, and asks a separate adequacy question. Review the candidates and listen to the recording before adopting a new ranking. Preserve the reviewed selection whenever a rerun is inconclusive.

```sh
python3 atelier/interview-editor.py rank --out build/proposed-fan-ranks.json
```
