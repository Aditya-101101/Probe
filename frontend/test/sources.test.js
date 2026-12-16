import assert from "node:assert/strict";
import test from "node:test";
import { extractSources } from "../src/utils/sources.js";

const SEARCH_OUTPUT = `Title: Example Research
URL: https://example.com/article
Snippet: Key details here.`;

test("extractSources marks URL scraped when reader summary cites it", () => {
  const sources = extractSources(
    SEARCH_OUTPUT,
    "Summary of https://example.com/article: key extracted facts."
  );
  assert.equal(sources.length, 1);
  assert.equal(sources[0].scraped, true);
  assert.match(sources[0].scrapedSummary, /key extracted facts/);
});

test("extractSources does not mark URL scraped when reader note says retrieval failed", () => {
  const sources = extractSources(
    SEARCH_OUTPUT,
    "No external webpage could be retrieved for https://example.com/article during reading."
  );
  assert.equal(sources.length, 1);
  assert.equal(sources[0].scraped, false);
  assert.equal(sources[0].scrapedSummary, "");
});

test("extractSources handles fixed no-URL failure note without phantom sources", () => {
  const sources = extractSources(
    SEARCH_OUTPUT,
    "No external webpage could be retrieved during reading; synthesize from verified search results only."
  );
  assert.equal(sources.length, 1);
  assert.equal(sources[0].scraped, false);
});
