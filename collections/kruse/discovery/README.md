# Discovering concepts and source leads

Run `python3 atelier/discover-interviews.py` from the repository root after importing updated transcripts. The command reads each recording listed in the canonical index, checks its cue count, and scans the complete normalized caption text locally.

**Named candidates.** The scan combines case-insensitive vocabulary and explicit caption aliases in `terms.tsv` with honorific-plus-name and scientific-phrase patterns. Consecutive cues can form one match. A speech gap over two seconds prevents matching across the gap. Each candidate stores the number of distinct matched cue spans and up to eight examples distributed across recordings. The time bounds refer to the matched cues. The excerpt includes neighboring cues for context.

**Unresolved leads.** The same scan collects mentions of papers, clinical trials, studies, publishing, discovery, invention, and researcher introductions. Nearby triggers of the same kind within twelve seconds share one lead. These appear alongside the named candidates and form the separate `unresolved.json` research queue. A trigger can occur in an anecdote or a question. Returning to the audio and tracing the original work are part of editorial review.

**Coverage.** Scanning every cue establishes corpus coverage. Vocabulary and English-language patterns can miss unlisted terms, indirect references and caption errors. A caption match proposes a topic or a research question. Verification of an identity, a priority claim or a study's findings needs independent source work.
