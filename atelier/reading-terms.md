# Discovering unfamiliar terms in a collection

Give the detector a JSON index with a `videos` array. Each item needs a stable `id` and a `transcript` path relative to the index. Each transcript is a JSON array of timed cues with numeric `start`, `end` (seconds) and `text`. The IDs can identify lectures, interviews or audio recordings from any provider. The detector currently uses English language patterns.

Run from the repository root:

    node atelier/term-discovery.mjs path/to/index.json path/to/reading-terms.json path/to/term-candidates.json

Start the reviewed terms file with an empty object. Examine each proposed term in its surrounding speech. Ask what a first-time listener would need to know to follow that sentence. Check the original audio when captions appear to have mangled a name. Merge aliases only when the context indicates the same meaning.

To publish a reader entry, add a stable key to the reviewed terms file. Set its `title`, `aliases` (surface spellings), `paragraphs` (definition, concrete example, and the speaker’s application), `source` (an original source URL), `label` (source link text), and `next` (keys for follow-up entries). Inspect the explanation itself for words a reader might still struggle with. Give those words their own entries and connect them through `next`. The published terms of this edition are in `collections/kruse/reading-terms.json`.

The term reader accepts the reviewed dictionary’s data path. The research queue accepts a candidates path and a transcript-link builder for the collection. These components can be reused when wiring a new collection into an Atlas edition.

The interview graph compiler promotes reviewed dictionary entries to graph entities when the edition builds. Use `graphConceptId` to reuse an existing concept with the same meaning. For an essay about a broader concept, use `topicConceptId` to attach the work to that topic. Keep the separate essay identity so a reader can distinguish the work from the phenomenon it discusses. The `next` array records editorial reading directions. A cue-level mention identifies where words appeared. Each relation answers a different question.

## Illustrations and collection coverage

Choose an illustration when locating a structure, following a process or distinguishing shapes would help the reader. In the collection's optional `term-figures.json`, map a reviewed term ID to an array of images. Each figure has a local `src` under `/assets/`, meaningful `alt`, a `caption` that tells readers what to look for, the creator's `credit`, a source `url`, and a `license` link when applicable. Check reuse rights before adding an asset. Several terms can point to the same figure with different captions.

After term discovery, run `node atelier/publish-reader.mjs <collection> <output-directory> <web-public-root>`. The publisher checks the references and assets, adds figures to the shared dictionary, and writes `reader-coverage.json`. The report lists uncovered concepts and counts unreviewed candidates. Review those candidates against their original speech before adding meanings and graph relationships.
