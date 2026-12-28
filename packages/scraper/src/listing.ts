import { JSDOM } from "jsdom";
import {
  BASE_URL,
  FIRST_LISTING_PAGE_SIZE,
  LISTING_PAGE_SIZE,
  LISTING_URL,
} from "./constants";
import type { ListingAuthor, ListingRow, PaperStatus } from "./types";
import { logger } from "./utils/logger";
import { fetchWithRetry } from "./utils/retry";

const PAPER_COUNT_REGEX = /out of (?<count>\d+)/u;
const LINGBUZZ_ID_REGEX = /\/lingbuzz\/(?<lingbuzzId>\d{6})/u;
const PERSON_USERNAME_REGEX = /\/_person\/(?<username>.*)/u;

/**
 * Gets the total paper count from the listing's pagination text.
 */
async function getPaperCount(): Promise<number> {
  const res = await fetchWithRetry(LISTING_URL);
  const html = await res.text();
  const { document } = new JSDOM(html).window;

  const pagination = document.querySelector(".further")?.textContent ?? "";
  const paperCount = PAPER_COUNT_REGEX.exec(pagination)?.[1];

  if (!paperCount) {
    throw new Error("Paper count not found");
  }

  return Number.parseInt(paperCount, 10);
}

/**
 * Generates paginated listing page URLs for lingbuzz.
 */
export async function generateListingUrls(
  customLimit?: number
): Promise<string[]> {
  const limit = customLimit ?? (await getPaperCount());
  const laterPages = Math.ceil(
    Math.max(0, limit - FIRST_LISTING_PAGE_SIZE) / LISTING_PAGE_SIZE
  );

  return [
    LISTING_URL,
    ...Array.from(
      { length: laterPages },
      (_, i) => `${LISTING_URL}?page=${i + 2}`
    ),
  ];
}

/**
 * Parses a single table row from a listing page into a ListingRow.
 */
export function parseListingRow(row: HTMLTableRowElement): ListingRow | null {
  const cells = row.querySelectorAll("td");
  if (cells.length < 4) {
    return null;
  }

  const [authorCell, statusCell, fileCell, titleCell] = cells;

  const status: PaperStatus = statusCell.textContent?.trim() || "";
  const authorsMap = new Map<number, ListingAuthor>();

  for (const [index, a] of Array.from(
    authorCell.querySelectorAll("a")
  ).entries()) {
    const nameContent = a.textContent?.trim().split(", ") || ["", ""];
    const author: ListingAuthor = {
      firstName: nameContent[1] || "",
      lastName: nameContent[0] || "",
      authorUrl: a.href ? new URL(a.href, BASE_URL).href : "",
      username: decodeURI(a.href).match(PERSON_USERNAME_REGEX)?.[1] || "",
    };
    authorsMap.set(index + 1, author);
  }

  const downloadUrl = fileCell.querySelector("a")?.href
    ? `${BASE_URL}${fileCell.querySelector("a")?.href.split("?")[0]}`
    : "";

  const title = titleCell.querySelector("a")?.textContent?.trim() || "";
  const titleLink = titleCell.querySelector("a")?.href || "";
  const idMatch = titleLink.match(LINGBUZZ_ID_REGEX);
  const paperId = idMatch ? idMatch[1] : "000000";
  const paperUrl = `${BASE_URL}/lingbuzz/${paperId}`;

  return {
    paperId,
    title,
    status,
    authors: authorsMap,
    downloadUrl,
    paperUrl,
  };
}

/**
 * Fetches a listing page and parses all rows into ListingRow objects.
 */
export async function fetchListingPage(url: string): Promise<ListingRow[]> {
  logger.info(`Fetching listing page: ${url}`);
  const res = await fetchWithRetry(url);
  const html = await res.text();
  const { document } = new JSDOM(html).window;

  const rows = document.querySelectorAll("table.articles tr");
  const results: ListingRow[] = [];

  for (const row of rows) {
    const parsed = parseListingRow(row as HTMLTableRowElement);
    if (parsed) {
      results.push(parsed);
    }
  }

  // An empty page would look like "nothing new" and end the scrape as a success.
  if (results.length === 0) {
    throw new Error(`No papers found on listing page: ${url}`);
  }

  return results;
}
