import fs from "node:fs";
import { JSDOM } from "jsdom";
import {
  BASE_URL,
  FIRST_PAGE_SIZE,
  PAGE_SIZE,
  PAPERS_FILE_PATH,
} from "../constants";
import type { Article, Author, Paper } from "../types";
import { logger } from "./logger";
import { fetchWithRetry } from "./retry";

const PERSON_USERNAME_REGEX = /\/_person\/(?<username>.*)/u;
const PAPER_COUNT_REGEX = /out of (?<count>\d+)/u;
const LINGBUZZ_ID_REGEX = /\/lingbuzz\/(?<lingbuzzId>\d{6})/u;

/**
 * Asynchronous function that retrieves HTML content for a specified paper ID.
 * Uses retry logic with exponential backoff for resilience.
 *
 * @param id - The ID of the paper to retrieve HTML content for.
 * @returns A Promise that resolves to the retrieved HTML content.
 */
export async function getPaperHtml(id: string): Promise<string> {
  logger.info(`Fetching paper ${id}`);
  const res = await fetchWithRetry(`https://ling.auf.net/lingbuzz/${id}`);
  return res.text();
}

export async function getPaperCount(listingUrl: string): Promise<number> {
  const res = await fetchWithRetry(listingUrl);
  const html = await res.text();
  const { document } = new JSDOM(html).window;

  const pagination = document.querySelector(".further")?.textContent ?? "";
  const paperCount = PAPER_COUNT_REGEX.exec(pagination)?.[1];

  if (!paperCount) {
    throw new Error("Paper count not found");
  }

  return Number.parseInt(paperCount, 10);
}

export async function generateUrls(
  listingUrl: string,
  customLimit?: number
): Promise<string[]> {
  const limit = customLimit || (await getPaperCount(listingUrl));
  const laterPages = Math.ceil(
    Math.max(0, limit - FIRST_PAGE_SIZE) / PAGE_SIZE
  );

  return [
    listingUrl,
    ...Array.from(
      { length: laterPages },
      (_, i) => `${listingUrl}?page=${i + 2}`
    ),
  ];
}

export async function getPageRows(url: string): Promise<HTMLTableRowElement[]> {
  const res = await fetchWithRetry(url);
  const html = await res.text();
  const { document } = new JSDOM(html).window;

  const rows =
    document.querySelectorAll<HTMLTableRowElement>("table.articles tr");

  if (rows.length === 0) {
    throw new Error(`No articles found on listing page: ${url}`);
  }

  return Array.from(rows);
}

export const extractArticlesFromRow = (
  row: HTMLTableRowElement
): Article | null => {
  const cells = row.querySelectorAll("td");
  if (cells.length < 4) {
    return null;
  }

  const [authorCell, , pdfCell, titleCell] = cells;
  const authorsArray = Array.from(authorCell.querySelectorAll("a")).entries();
  const authors: Author[] = [];
  const authorsMap = new Map<number, Author>();

  for (const [index, a] of authorsArray) {
    const author: Author = {
      firstName: a.textContent?.trim().split(" ")[0] || "",
      lastName: a.textContent?.trim().split(" ")[1] || "",
      authorUrl: a.href || "",
      username: decodeURI(a.href).match(PERSON_USERNAME_REGEX)?.[1] || "",
    };

    authors.push(author);
    authorsMap.set(index + 1, author);
  }

  const pdfLink = pdfCell.querySelector("a")?.href
    ? `${BASE_URL}${pdfCell.querySelector("a")?.href.split("?")[0]}`
    : null;
  const title = titleCell.querySelector("a")?.textContent?.trim() || "";
  const titleLink = titleCell.querySelector("a")?.href || "";
  const idMatch = titleLink.match(LINGBUZZ_ID_REGEX);
  const id = idMatch ? idMatch[1] : "000000";
  const paperURL = `https://ling.auf.net/lingbuzz/${id}`;

  return {
    id,
    authors: Object.fromEntries(authorsMap),
    pdfLink,
    paperURL,
    title,
  };
};

/**
 * Loads previously scraped papers data from a JSON file.
 *
 * @param papersFilePath - The path to the papers JSON file. Defaults to PAPERS_FILE_PATH.
 * @returns A promise that resolves to an array of Paper objects.
 * @throws If there is an error loading the papers data.
 */
export async function loadPapers(
  papersFilePath = PAPERS_FILE_PATH
): Promise<Paper[]> {
  try {
    if (!fs.existsSync(papersFilePath)) {
      logger.info(`Creating ${papersFilePath}`);
      await fs.promises.writeFile(papersFilePath, JSON.stringify([]));
    }
    return JSON.parse(await fs.promises.readFile(papersFilePath, "utf-8"));
  } catch (error) {
    logger.error("Failed to load papers:", error);
    throw new Error("Error loading papers data", { cause: error });
  }
}

/**
 * Merges newly scraped papers with the existing list of papers.
 * Existing papers with the same ID are preserved.
 *
 * @param newPapers - The new papers to be added.
 * @param existingPapers - The current list of existing papers.
 * @returns The updated list of papers, sorted by ID.
 */
export function updatePapers(
  newPapers: Paper[],
  existingPapers: Paper[]
): Paper[] {
  const merged = new Map<string, Paper>();
  for (const paper of existingPapers) {
    merged.set(paper.id, paper);
  }
  for (const paper of newPapers) {
    if (!merged.has(paper.id)) {
      merged.set(paper.id, paper);
    }
  }
  return Array.from(merged.values()).sort(
    (a, b) => Number.parseInt(a.id, 10) - Number.parseInt(b.id, 10)
  );
}

/**
 * Splits an array into chunks of a specified size.
 * Does not mutate the original array.
 *
 * @template T - The type of elements in the array.
 * @param {T[]} array - The array to be chunked.
 * @param {number} chunkSize - The size of each chunk.
 * @returns {T[][]} - An array of chunks, where each chunk is an array of elements.
 */
export function chunkArray<T>(array: T[], chunkSize: number): T[][] {
  const results: T[][] = [];
  for (let i = 0; i < array.length; i += chunkSize) {
    results.push(array.slice(i, i + chunkSize));
  }
  return results;
}

/**
 * Maps over an array with a specified concurrency limit.
 *
 * @template T - The type of elements in the input array.
 * @template R - The type of the result of the mapping function.
 * @param {T[]} items - The array to map over.
 * @param {number} concurrency - The maximum number of concurrent promises.
 * @param {(item: T) => Promise<R>} fn - The mapping function.
 * @returns {Promise<R[]>} - A promise that resolves to an array of results.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  const executing = new Set<Promise<void>>();
  const promises: Promise<void>[] = [];

  for (const [index, item] of items.entries()) {
    if (executing.size >= concurrency) {
      // biome-ignore lint/performance/noAwaitInLoops: this await throttles the worker pool to the requested concurrency
      await Promise.race(executing);
    }

    const p = fn(item).then((result) => {
      results[index] = result;
    });

    const wrapper = p.finally(() => {
      executing.delete(wrapper);
    });

    executing.add(wrapper);
    promises.push(wrapper);
  }

  await Promise.all(promises);
  return results;
}
