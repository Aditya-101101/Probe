export const HERO_SUGGESTIONS = [
  "Solid-state battery breakthroughs",
  "Local-first software architecture",
  "Small modular nuclear reactors",
  "AI agents in clinical workflows",
];

export const AGENT_NODES = [
  {
    id: "search",
    step: "01",
    verb: "Discover",
    name: "Search Agent",
    x: 96,
    y: 88,
    dx: -114,
    dy: -102,
    summary:
      "Queries the live web with focused prompts and preserves titles, URLs, and key findings.",
  },
  {
    id: "reader",
    step: "02",
    verb: "Understand",
    name: "Reader Agent",
    x: 324,
    y: 88,
    dx: 114,
    dy: -102,
    summary:
      "Selects a relevant public webpage from search results, scrapes its text, and extracts core facts.",
  },
  {
    id: "writer",
    step: "03",
    verb: "Synthesize",
    name: "Writer",
    x: 324,
    y: 292,
    dx: 114,
    dy: 102,
    summary:
      "Combines search findings and scraped context into a structured Markdown report streamed live.",
  },
  {
    id: "critic",
    step: "04",
    verb: "Evaluate",
    name: "Critic",
    x: 96,
    y: 292,
    dx: -114,
    dy: 102,
    summary:
      "Reviews the completed report with a score out of 10, concrete strengths, and improvement areas.",
  },
];

export const PREVIEW_TABS = [
  { id: "report", label: "Research Report" },
  { id: "sources", label: "Sources" },
  { id: "activity", label: "Agent Activity" },
  { id: "critic", label: "Critic Review" },
];

export const HOW_IT_WORKS_STEPS = [
  {
    id: "discover",
    number: "01",
    title: "Discover",
    agent: "Search Agent",
    short: "Find relevant information across the web.",
    detail:
      "A ReAct search agent formulates a focused query through Tavily search, collecting article titles, URLs, and concise snippets for downstream synthesis.",
  },
  {
    id: "understand",
    number: "02",
    title: "Understand",
    agent: "Reader Agent",
    short: "Extract meaningful content from selected sources.",
    detail:
      "The reader agent chooses a high-signal public URL from the search output, fetches and parses its webpage text, and distills key facts while treating page content as untrusted data.",
  },
  {
    id: "synthesize",
    number: "03",
    title: "Synthesize",
    agent: "Writer",
    short: "Transform gathered information into structured research.",
    detail:
      "An LCEL writing chain streams a Markdown report organized into an Introduction, Key Findings, Conclusion, and Sources—ready to read, copy, or export.",
  },
  {
    id: "evaluate",
    number: "04",
    title: "Evaluate",
    agent: "Critic",
    short: "Review the report and identify areas for improvement.",
    detail:
      "A structured critic chain scores the generated report, highlights concrete strengths, points out gaps to inspect further, and delivers a concise verdict.",
  },
];
