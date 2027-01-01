// Base URLs
export const BASE_URL = "https://ling.auf.net/";
// Lists every paper; the front page leaves some out
export const LISTING_URL = "https://ling.auf.net/lingbuzz/buzz";
export const PAPERS_FILE_PATH = "./papers.json";

// Scraping configuration
export const CHUNK_SIZE = 5; // Number of concurrent requests
export const MAX_RETRIES = 3; // Maximum retry attempts for failed requests
export const RETRY_BASE_DELAY_MS = 1000; // Base delay for exponential backoff

// Pagination configuration (lingbuzz-specific)
export const FIRST_PAGE_SIZE = 50; // Papers on the first listing page
export const PAGE_SIZE = 100; // Papers on each later listing page

// Paper ID configuration
export const PAPER_ID_LENGTH = 6; // Length of zero-padded paper IDs
export const PAPER_ID_START = 2; // First valid paper ID
