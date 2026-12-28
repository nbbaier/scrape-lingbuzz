import { JSDOM } from "jsdom";
import type { PaperHeading } from "./parsing-helpers";
import { parseAbstract, parseHeading, parseTable } from "./parsing-helpers";
import type { Paper } from "./schemas";
import { PaperSchema } from "./schemas";
import { splitKeywords } from "./split-keywords";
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

export function parsePaper(html: string, paperId: string): Paper | null {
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
  const { title, authors, date } = headerData;
  const published_in = normalizeText(
    getTableValue(rowTexts, ["published in", "publication", "published"])
  );
  const keywords_raw = normalizeText(
    getTableValue(rowTexts, ["keywords", "key words", "key-words"])
  );
  const keywords = splitKeywords(keywords_raw);
  const downloads = parseDownloads(rowTexts);
  const abstract = parseAbstract(extractRawAbstract(document));

  const paperData = {
    id: paperId,
    title,
    authors,
    date,
    published_in,
    keywords_raw,
    keywords,
    abstract,
    downloads,
    link: `https://ling.auf.net/lingbuzz/${paperId}`,
  };

  try {
    return PaperSchema.parse(paperData);
  } catch (error) {
    logger.error(`Validation failed for paper ${paperId}`, error);
    return null;
  }
}
