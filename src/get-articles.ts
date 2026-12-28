import { write } from "bun";
import { CHUNK_SIZE, LISTING_URL } from "./constants";
import type { Article } from "./types";
import {
  chunkArray,
  extractArticlesFromRow,
  generateUrls,
  getPageRows,
} from "./utils/utils";

const pagesToScrape = await generateUrls(LISTING_URL);
const allArticles: Article[] = [];

const chunks = chunkArray(pagesToScrape, CHUNK_SIZE);

for (const chunk of chunks) {
  const chunkPromises = chunk.map(async (page) => {
    console.log(`Scraping ${page}`);
    const rows = await getPageRows(page);
    return Array.from(rows)
      .map((row) => extractArticlesFromRow(row))
      .filter((article): article is Article => article !== null);
  });

  // biome-ignore lint/performance/noAwaitInLoops: chunks cap concurrent page requests at CHUNK_SIZE
  const results = await Promise.all(chunkPromises);
  for (const articles of results) {
    allArticles.push(...articles);
  }
}

await write("articles.json", JSON.stringify(allArticles, null, 2));
