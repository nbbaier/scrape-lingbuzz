import { JSDOM } from "jsdom";
import { BASE_URL } from "./constants";
import type { PaperHeading } from "./parsing-helpers";
import { parseAbstract, parseHeading, parseTable } from "./parsing-helpers";
import { ParsedPaperSchema } from "./schemas";
import { splitKeywords } from "./split-keywords";
import type { ParsedPaper } from "./types";
import { logger } from "./utils/logger";

const QUOTE_REGEX = /"/gu;
const WHITESPACE_REGEX = /\s+/gu;
const DOWNLOAD_COUNT_REGEX = /\d+/u;

const stripControlChars = (value: string): string =>
  Array.from(value)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return !(code <= 31 || (code >= 127 && code <= 159));
    })
    .join("");

const normalizeText = (value: string): string =>
  stripControlChars(value)
    .replace(QUOTE_REGEX, "'")
    .replace(WHITESPACE_REGEX, " ")
    .trim();

const getTableValue = (table: Map<string, string>, keys: string[]): string => {
  for (const key of keys) {
    const value = table.get(key);
    if (value) {
      return value;
    }
  }
  return "";
};

const parseHeaderData = (
  document: Document,
  paperId: string
): PaperHeading | null => {
  const heading = parseHeading(document);

  if (!heading || heading.authors.length === 0) {
    logger.warn(`Missing header data for paper ${paperId}`);
    return null;
  }

  return {
    title: normalizeText(heading.title),
    authors: heading.authors.map(normalizeText),
    date: normalizeText(heading.date),
  };
};

const parseDownloads = (rowTexts: Map<string, string>): number => {
  const downloadStr = getTableValue(rowTexts, [
    "downloaded",
    "downloads",
    "downloaded times",
  ]);

  if (!downloadStr) {
    return 0;
  }

  const match = downloadStr.match(DOWNLOAD_COUNT_REGEX);
  return match ? Number.parseInt(match[0], 10) || 0 : 0;
};

/**
 * Papers without an abstract have no `.abstract` element at all. Line breaks
 * become whitespace so the words around them aren't joined together.
 */
const extractRawAbstract = (document: Document): string => {
  const abstract = document.querySelector("body > .abstract");
  for (const element of abstract?.querySelectorAll("br, p, div, li") ?? []) {
    element.after("\n");
  }
  return abstract?.textContent ?? "";
};

export function parsePaperPage(
  html: string,
  paperId: string
): ParsedPaper | null {
  const { document } = new JSDOM(html).window;
  const pageTitle = document.querySelector("title")?.textContent;

  if (pageTitle === "lingbuzz - archive of linguistics articles") {
    logger.info(`No paper found for ${paperId}`);
    return null;
  }

  const rowTexts = parseTable(document);

  const headerData = parseHeaderData(document, paperId);
  if (!headerData) {
    return null;
  }
  const { title, date } = headerData;
  const publishedIn = normalizeText(
    getTableValue(rowTexts, ["published in", "publication", "published"])
  );
  const keywordsRaw = normalizeText(
    getTableValue(rowTexts, ["keywords", "key words", "key-words"])
  );
  const keywords = splitKeywords(keywordsRaw);
  const downloads = parseDownloads(rowTexts);
  const abstract = parseAbstract(extractRawAbstract(document));

  const paperData: ParsedPaper = {
    lingbuzzId: paperId,
    title,
    date,
    publishedIn,
    keywordsRaw,
    keywords,
    abstract,
    downloads,
    downloadUrl: `${BASE_URL}/lingbuzz/${paperId}/current.pdf`,
    paperUrl: `${BASE_URL}/lingbuzz/${paperId}`,
  };

  try {
    return ParsedPaperSchema.parse(paperData);
  } catch (error) {
    logger.error(`Validation failed for paper ${paperId}`, error);
    return null;
  }
}
