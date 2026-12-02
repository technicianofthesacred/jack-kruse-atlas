# Research records

A research record follows one statement at a specific recording time. Keep the caption spelling and the proposed identity distinguishable. When a recording has several speakers, use the conversation as the source unless the individual speaker has been identified.

For each source, retain the question the investigators asked, how they answered it, the result, and the boundary on what can be inferred. Identify the organism, population or material and the outcome measured when relevant. For a regulatory or historical claim, use the dated decision, original work or contemporary record. Mark a paper chosen for background differently in the explanation from a paper the speaker explicitly names. Leave disputed dates, unnamed co-discoverers and unresolved experiments as open questions.

Edit the versioned records before building. Each dossier ID stays stable across revisions. Keep the source video ID and the fractional start time from its normalized speech track. The research tab shows the saved evidence at that address even if the original article later moves. Retain the original URL or DOI when adding a replacement source and explain any substantive revision in Git.

Run `python3 atelier/discover-interviews.py` to rebuild the candidate queue after transcript changes. Run `node atelier/research.mjs` to validate and compile the checked records. The `research-graph.json` export retains the timestamp, claim, study metadata, methods, results, inference limits and open questions as connected records. Accepted matches between a discovery candidate and a dossier live in `discovery/dossier-matches.json`.
