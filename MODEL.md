# Find concept mentions with a local model

Run the following from the atlas directory on a Mac with Ollama running and the listed model installed. Set `capture_dir` to the directory of complete normalized transcripts from the local research edition. The public guest records contain editorial study notes. The CLI sends captions only to the Ollama service on this computer and makes zero paid API calls. It uses Python’s standard library.

```sh
capture_dir=/path/to/local/captures
python3 scripts/suggest.py \
  "$capture_dir/SiBFtwbyv44.normalized.json" "$capture_dir/qa3FaUXZFSc.normalized.json" \
  "$capture_dir/gXjj2EoElFg.normalized.json" "$capture_dir/luMHcGTAhA8.normalized.json" \
  "$capture_dir/rcX4zLNY2J4.normalized.json" "$capture_dir/oK9_j6fa2P4.normalized.json" \
  --model qwen3:8b --max-batches 6 \
  --out review/concept-suggestions.json
```

The first pass samples the middle of each interview. For a known passage, pass one complete capture with `--window START END` in seconds. The output preserves that recording’s original cue numbers. Each subsequent invocation processes up to six additional batches. Raise `--max-batches` to complete a larger pass. Use `--max-batches 0` to rebuild the report from the local cache without inference. The report lists completed and total batches per video. Preserve the adjacent `.concept-cache` directory to resume. It keys results by source cues, concept vocabulary, model digest and inference settings.

Each suggestion carries a reusable concept ID, a one-based cue number, a short verbatim term, start and end in seconds, and a timestamped YouTube link. The CLI accepts a suggestion only when the term occurs literally in the identified cue and shares a word with the concept title. These checks verify the citation. A reviewer still decides whether the caption supports the concept, which speaker said it, and whether a proposed new name duplicates an existing concept. A suggestion enters the published graph only after editorial review of the idea, passage and connection. The command writes a separate review file.

The [verified sample](scripts/suggestions.sample.json) records 14 caption-grounded suggestions from 7 bounded windows across all six interviews. Qwen independently identified leptin in both Danny Jones interviews and in the Rubin/Huberman recording. The manifest preserves the model digest, source cue numbers and window times. Automatic captions and model titles can misspell terms. The curated atlas uses the editor’s reviewed wording.
