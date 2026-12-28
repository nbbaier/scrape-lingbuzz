# Agent Guidelines

## Project Overview

This is an automated web scraper for the lingbuzz linguistics paper archive (https://ling.auf.net/lingbuzz). It runs on a GitHub Actions schedule (every 8 hours) to scrape new paper metadata and store it in `papers.json`.

## Runtime

This project uses **Bun** as the JavaScript runtime, not Node.js. All commands must be run with `bun`:

```bash
bun run src/index.ts
```

## Common Commands

### Running the scraper

```bash
# Main scraper (default entry point)
bun run src/index.ts

# Alternative entry point for article listing
bun run src/get-articles.ts
```

### Code quality

```bash
# Check formatting and linting
bun run check

# Fix auto-fixable issues
bun run fix

# Type check
bun run typecheck

# Everything CI runs, in one command: lint, typecheck and tests for the root
# and every workspace (about 5 seconds)
bun run verify
```

Prefer `bun run verify` over running the lint, typecheck and test commands one
at a time: it is one tool call instead of nine, and it exits non-zero on the
first failure, so there is no need to append `; echo "EXIT: $?"`.

## Code Architecture

### Scraping Flow

The scraper operates in two modes:

1. **Initial scrape** (when `papers.json` is empty):
   - Determines the newest paper ID from the "All the Buzz" listing (`/lingbuzz/buzz`), which has every paper; the front page leaves some out
   - Scrapes all papers from ID 2 to the newest ID

2. **Incremental scrape** (default):
   - Compares the IDs on the first listing page against existing `papers.json`
   - Only scrapes new papers not yet in the database

### Key Components

**Entry point** (`src/index.ts`):

- Loads existing papers from `papers.json`
- Calls `newIds()` to detect new papers in the listing
- Scrapes papers in chunks of 5 concurrently using `mapWithConcurrency()`
- Merges new papers with existing data, strips control characters, and writes to `papers.json`

**ID detection** (`src/new-ids.ts`):

- `getListedIds()`: Extracts the paper IDs from the first page of the listing; throws if there are none
- `newestId()`: Returns the highest listed ID
- `newIds()`: Compares listed IDs with existing papers to find new ones

**Main Parsing Logic** (`src/parsing.ts`):

- `parsePaper()`: Orchestrates the parsing of a single paper's HTML
- `normalizeText()`: Strips control characters and converts double quotes to single quotes
- `extractRawAbstract()`: Extracts the abstract text from the `.abstract` element (absent when a paper has no abstract)

**HTML parsing helpers** (`src/parsing-helpers.ts`):

- `parseHeading()`: Extracts title, authors, and date from the `.heading` element
- `parseTable()`: Parses the metadata table into a key-value map
- `parseAbstract()`: Cleans abstract text by normalizing whitespace

**Validation & Types** (`src/schemas.ts` and `src/types.ts`):

- `PaperSchema`: Zod schema for validating paper metadata
- `ArticleSchema`: Zod schema for article listing data
- Both files define TypeScript types inferred from or corresponding to these schemas

**Keyword Processing** (`src/split-keywords.ts`):

- `splitKeywords()`: Splits keyword strings by commas (respecting brackets) and other delimiters

**Data utilities** (`src/utils/`):

- `getPaperHtml()` (`utils.ts`): Fetches HTML for a specific paper ID
- `loadPapers()` (`utils.ts`): Loads existing papers.json (creates empty file if missing)
- `updatePapers()` (`utils.ts`): Merges new papers into existing data without duplicates
- `mapWithConcurrency()` (`utils.ts`): Generic utility for concurrent execution in chunks
- `logger` (`logger.ts`): Winston-based logger for consistent output
- `withRetry()` (`retry.ts`): Wrapper for retrying failed operations with exponential backoff

### Data Models

**Paper type** (from `src/schemas.ts`):

```typescript
{
  id: string;          // 6-digit padded ID (e.g., "007234")
  title: string;
  authors: string[];   // Array of author names
  date: string;
  published_in: string;
  keywords: string[];
  keywords_raw: string;
  abstract: string;
  link: string;        // Full URL to paper
  downloads: number;
}
```

**Article type** (from `src/schemas.ts`):
Used by the alternative scraper in `src/get-articles.ts` for listing view parsing.

### HTML Parsing Strategy

The scraper depends on these parts of the lingbuzz HTML (redesigned in December 2026):

- Listing pages: `table.articles`, with the total paper count in `.further`
- Paper pages: `.heading`, `.abstract`, and the metadata in `body > table`

A run fails if the listing has no papers, or if new papers are found but none can be scraped. Real pages are saved in `packages/scraper/tests/fixtures/` and used by the tests for both scrapers; refresh them when the site changes.

When the scraper fails, these hardcoded selectors in `src/parsing.ts` and `src/parsing-helpers.ts` are the first place to check.

### Data Cleaning

Paper metadata undergoes several transformations:

- Double quotes → single quotes (for JSON compatibility)
- Control characters stripped (custom `stripControlChars` and regex)
- Multiple spaces collapsed to single space
- Keywords split by commas (but ignoring commas inside brackets/parens) and other delimiters (·, -, –, , /)

### GitHub Actions Integration

The workflow (`.github/workflows/scrape.yml`):

1. Runs every 8 hours (cron: `0 */8 * * *`)
2. Executes `bun run src/index.ts`
3. Formats `papers.json` using `jq`
4. Commits changes with timestamp if data changed

---

## Agent skills

### Issue tracker

Issues live in GitHub Issues (nbbaier/scrape-lingbuzz), via the `gh` CLI. External PRs are not a triage surface. See `docs/agents/issue-tracker.md`.

### Triage labels

Default label vocabulary (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix) — no overrides. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

# Ultracite Code Standards

This project uses **Ultracite**, a zero-config preset that enforces strict code quality standards through automated formatting and linting via Biome.

## Quick Reference

- **Format code**: `bun run fix`
- **Check for issues**: `bun run check`
- **Type check**: `bun run typecheck`

## Core Principles

Write code that is **performant, type-safe, and maintainable**. Focus on clarity and explicit intent over brevity.

### Type Safety & Explicitness

- Use explicit types for function parameters and return values when they enhance clarity
- Prefer `unknown` over `any` when the type is genuinely unknown
- Use const assertions (`as const`) for immutable values and literal types
- Leverage TypeScript's type narrowing instead of type assertions
- Use meaningful variable names instead of magic numbers - extract constants with descriptive names

### Modern JavaScript/TypeScript

- Use arrow functions for callbacks and short functions
- Prefer `for...of` loops over `.forEach()` and indexed `for` loops
- Use optional chaining (`?.`) and nullish coalescing (`??`) for safer property access
- Prefer template literals over string concatenation
- Use destructuring for object and array assignments
- Use `const` by default, `let` only when reassignment is needed, never `var`

### Async & Promises

- Always `await` promises in async functions - don't forget to use the return value
- Use `async/await` syntax instead of promise chains for better readability
- Handle errors appropriately in async code with try-catch blocks
- Don't use async functions as Promise executors

### Error Handling & Debugging

- Remove `console.log`, `debugger`, and `alert` statements from production code
- Throw `Error` objects with descriptive messages, not strings or other values
- Use `try-catch` blocks meaningfully - don't catch errors just to rethrow them
- Prefer early returns over nested conditionals for error cases

### Code Organization

- Keep functions focused and under reasonable cognitive complexity limits
- Extract complex conditions into well-named boolean variables
- Use early returns to reduce nesting
- Prefer simple conditionals over nested ternary operators
- Group related code together and separate concerns

### Security

- Validate and sanitize user input
- Avoid `eval()` or dangerous string-to-code executions

### Performance

- Avoid spread syntax in accumulators within loops
- Use top-level regex literals instead of creating them in loops
- Prefer specific imports over namespace imports

## Testing

- Write assertions inside `it()` or `test()` blocks
- Avoid done callbacks in async tests - use async/await instead
- Don't use `.only` or `.skip` in committed code
- Keep test suites reasonably flat - avoid excessive `describe` nesting

## When Biome Can't Help

Biome's linter will catch most issues automatically. Focus your attention on:

1. **Business logic correctness** - Biome can't validate your algorithms
2. **Meaningful naming** - Use descriptive names for functions, variables, and types
3. **Architecture decisions** - Component structure, data flow, and API design
4. **Edge cases** - Handle boundary conditions and error states
5. **Documentation** - Add comments for complex logic, but prefer self-documenting code
