import { JSDOM } from "jsdom";
import { LISTING_URL } from "./constants";
import type { Paper } from "./types";
import { logger } from "./utils/logger";
import { fetchWithRetry } from "./utils/retry";
import { loadPapers } from "./utils/utils";

const LINGBUZZ_ID_REGEX = /\/lingbuzz\/(?<lingbuzzId>\d{6})/u;

/**
 * Retrieves the paper IDs on the first page of the "All the Buzz" listing.
 *
 * @returns A promise that resolves to an array of unique paper IDs.
 * @throws If the listing table is missing or contains no paper links.
 */
async function getListedIds(): Promise<number[]> {
  const res = await fetchWithRetry(LISTING_URL);
  const html = await res.text();
  const { document } = new JSDOM(html).window;

  const table = document.querySelector("table.articles");
  if (!table) {
    throw new Error("Failed to scrape listing: articles table not found");
  }

  const ids = new Set<number>();
  for (const link of table.querySelectorAll("a")) {
    const id = LINGBUZZ_ID_REGEX.exec(link.href)?.[1];
    if (id) {
      ids.add(Number.parseInt(id, 10));
    }
  }

  if (ids.size === 0) {
    throw new Error("Failed to scrape listing: no paper IDs found");
  }

  return [...ids];
}

/**
 * Retrieves the newest ID from the listing.
 *
 * @returns A promise that resolves to the newest ID as a number.
 */
export async function newestId(): Promise<number> {
  return Math.max(...(await getListedIds()));
}

/**
 * Retrieves the new IDs from the listing and compares them with the IDs of the current papers.
 *
 * @returns A promise that resolves to an array of new IDs.
 */
export async function newIds(): Promise<number[]> {
  const listedIds = await getListedIds();

  let currentPapers: Paper[] = [];

  try {
    currentPapers = await loadPapers();
    if (currentPapers.length === 0) {
      logger.info("No papers found in papers.json");
      return [];
    }
  } catch (e) {
    logger.error("Failed to load papers:", e);
    return [];
  }

  const currentIds = new Set(
    currentPapers.map((paper) => Number.parseInt(paper.id, 10))
  );

  const newPaperIds = listedIds.filter((id) => !currentIds.has(id));

  if (newPaperIds.length > 0) {
    logger.info(`Found ${newPaperIds.length} new paper IDs in the listing`);
  }

  return newPaperIds;
}
