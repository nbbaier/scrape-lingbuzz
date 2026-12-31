export interface PaperHeading {
  authors: string[];
  date: string;
  title: string;
}

const LEADING_COMMA_REGEX = /^\s*,\s*/u;

/**
 * Parses the heading of a paper page: the title is in an `h1`, each author is
 * in its own `span`, and the date is loose text after the authors.
 *
 * @param document - The document to parse.
 * @returns The raw heading fields, or null if the page has no paper heading.
 */
export function parseHeading(document: Document): PaperHeading | null {
  const heading = document.querySelector("body > .heading");
  const title = heading?.querySelector("h1")?.textContent?.trim();
  if (!(heading && title)) {
    return null;
  }

  const authors = Array.from(heading.querySelectorAll(":scope > span"))
    .map((span) =>
      (span.textContent ?? "").replace(LEADING_COMMA_REGEX, "").trim()
    )
    .filter(Boolean);

  const date = Array.from(heading.childNodes)
    .filter((node) => node.nodeType === node.TEXT_NODE)
    .map((node) => node.textContent?.trim() ?? "")
    .filter(Boolean)
    .join(" ");

  return { title, authors, date };
}

/**
 * Parses a table in a document and returns a map of key-value pairs.
 *
 * @param document - The document to parse.
 * @returns A map of key-value pairs representing the parsed table.
 */
export function parseTable(document: Document): Map<string, string> {
  const table = document.querySelector("body > table");
  if (!table) {
    return new Map();
  }

  const tableDataMap = new Map<string, string>();
  for (const row of table.querySelectorAll("tr")) {
    const cells = Array.from(row.querySelectorAll("td"))
      .map((td) => td.textContent?.trim())
      .filter(Boolean); // This removes any falsy values, including empty strings

    if (cells.length >= 2) {
      const key = (cells[0] ?? "").replace(":", "").trim();
      const value = cells[1] || "";
      const normalizedKey = key.toLowerCase().replace(/\s+/gu, " ").trim();
      tableDataMap.set(normalizedKey, value);
    }
  }

  return tableDataMap;
}

/**
 * Parses the raw abstract string by replacing double quotes with single quotes,
 * newlines with spaces, and multiple spaces with a single space.
 *
 * @param rawAbstract - The raw abstract string to be parsed.
 * @returns The parsed abstract string.
 */
export function parseAbstract(rawAbstract: string): string {
  return rawAbstract
    .replace(/"/gu, "'")
    .replace(/\n/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}
