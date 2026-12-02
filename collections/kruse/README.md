# Jack Kruse interview collection

Open the Jack Kruse collection from the Library, or visit `/explore/jack-kruse?sel=kruse%3Aconcept%2Fleptin` to start on leptin. The collection uses the same study workspace, graph canvas, and selection URL format as the Vedas. Each selected concept links to a definition, related concepts, background reading, and timed passages. Each transcript opens at the selected cue and links to the corresponding YouTube recording.

The versioned index contains the Atelier export for the collection. The nine files in `transcripts/` contain full speech cues for the matching YouTube editions. See `provenance.json` for the source revision. Each recording credits its uploader and caption method.

To rebuild from these committed files, run `node atelier/interviews.mjs` from the repository root. The production build runs the same command. To refresh the canonical data from a newer graph export, run `node atelier/interviews.mjs <atlas-site-directory> <full-interviews-batch.json>` and then rebuild. Review the fan guides when the concepts, source cues, or editorial passage IDs change.

In `fan-guides.json`, each reviewed concept links to one of its cited passages. Terra reviewed the options. Jev compared candidate clips in both orders, and a separate question assessed the chosen clip as a standalone explanation. An adequacy score below 0.75 selects the in-context label. Readers can always open the other passages and the written explanation. Models are used at editorial time. Browsing requires no model account or API key.

### Researching an attribution

Open **Research** to search checked claims or investigate leads across the transcripts. Each checked dossier is a selectable node in the map. From “Who discovered melanopsin?” you can read the 1998 discovery, the 2000 localization study and the 2002 functional test alongside their separate methods and limits. The dossier includes the original recording time and the remaining historical question about the meeting. Choose a candidate in Research leads to inspect the actual cue before deciding whether it refers to the same person or work.

The collection stores the detailed records in Git. See [research record conventions](dossiers/README.md) and the [discovery workflow](discovery/README.md).

### Jev ingestion and Atelier

Run `npm run ingest:jev` with `TYPESAFE_API_KEY` available to the process to triage the unreviewed candidates. The review screen offers **Jev picks** beside **In the graph** and **All discoveries** when results are available. A pick is a suggestion to explain a term. Its original transcript passage remains available for checking the meaning and caption spelling. Production builds consume the saved decisions without contacting Jev.

The Atelier build enrolls each reviewed term at its canonical node, plus its directed relationships and their evidence. Its public catalog at `/data/atelier.json` points to the compiled ontology. In that ontology, each relationship has its own record carrying the native predicate, subject, object and provenance. This preserves the distinction between an editorial reading suggestion and a sourced claim.
