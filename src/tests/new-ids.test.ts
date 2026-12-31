import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import { newestId, newIds } from "../new-ids";
import type { Paper } from "../types";
import { fetchWithRetry } from "../utils/retry";
import { loadPapers } from "../utils/utils";

vi.mock("../utils/retry", () => ({ fetchWithRetry: vi.fn() }));
vi.mock("../utils/utils", () => ({ loadPapers: vi.fn() }));

// Real listing page, cut down to its first four papers
const listingHtml = readFileSync(
  new URL(
    "../../packages/scraper/tests/fixtures/listing.html",
    import.meta.url
  ),
  "utf-8"
);

const storedPaper = (id: string): Paper => ({
  id,
  title: "Stored",
  authors: [],
  date: "",
  published_in: "",
  keywords: [],
  keywords_raw: "",
  abstract: "",
  link: "",
  downloads: 0,
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("newIds", () => {
  test("returns listed IDs that are not stored, without duplicates", async () => {
    vi.mocked(fetchWithRetry).mockResolvedValue(new Response(listingHtml));
    vi.mocked(loadPapers).mockResolvedValue([storedPaper("010639")]);

    expect(await newIds()).toEqual([10_641, 10_587, 10_640]);
  });

  test("throws when the articles table is missing", async () => {
    vi.mocked(fetchWithRetry).mockResolvedValue(
      new Response("<table><tr><td>Redesigned</td></tr></table>")
    );

    await expect(newIds()).rejects.toThrow("articles table not found");
  });

  test("throws when the articles table lists no papers", async () => {
    vi.mocked(fetchWithRetry).mockResolvedValue(
      new Response('<table class="articles"></table>')
    );

    await expect(newIds()).rejects.toThrow("no paper IDs found");
  });
});

describe("newestId", () => {
  test("returns the highest listed ID", async () => {
    vi.mocked(fetchWithRetry).mockResolvedValue(new Response(listingHtml));

    expect(await newestId()).toBe(10_641);
  });
});
