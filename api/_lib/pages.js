// Share copy of the app's fixed pages (crawler meta tags and /api/og?type=page&page=…).
export const PAGES = {
  cosmos: ["The 3D Cosmos · Sūtra Atlas", "Every entity of every Sacred Text in one sky: one galaxy per text around the golden core of cross-text hubs."],
  renaissance: ["Open Renaissance · Sūtra Atlas", "Coverage of the canon, how to add a Sacred Text, and the remote MCP server that lets any AI cite Sūtra Atlas verse by verse."],
  about: ["About · Sūtra Atlas", "About this edition and its source, the Viśvarūpa knowledge graph of classical Indian texts."],
  compare: ["Comparator · Sūtra Atlas", "The Rāmāyaṇa and the Mahābhārata side by side: two topologies of dharma, computed from the verse-cited graph."],
  paths: ["Sūtra Path · Sūtra Atlas", "Trace the verse-cited thread between any two figures, places or concepts across nine Sacred Texts: every hop stands on its verse."],
  concepts: ["Concept Evolution · Sūtra Atlas", "Watch one concept travel through the Sacred Texts that attest it, verse by verse, from the Vedas to Kashmir Śaivism."],
  chains: ["Karma Chains · Sūtra Atlas", "Curses, boons, vows and dharma conflicts traced hop by hop through the epics; every hop cites its verse."],
};

/** a name as a title shows it (data labels such as the Aṣṭāvakra Gītā's "aṣṭāvakra" keep their own case) */
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
