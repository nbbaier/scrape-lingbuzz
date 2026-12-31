# scrape-lingbuzz

scraping lingbuzz paper metadata with github actions

## Workspace verification

Run `bun run verify` for the standard Bun checks. To try the pilot after
`bun install --frozen-lockfile`, run `bun run verify:vp` for a fresh local
check. Vite+ runs the existing typecheck and full Vitest suite in each of the
root, db, scraper and API directories in parallel, then runs Ultracite.
GitHub Actions still runs the individual Bun commands on fresh runners.

For repeat checks on the same machine, `bun run verify:vp:cached` can replay
successful typechecks and tests from the local Vite+ cache. Lint always runs.
Replayed logs show the original test durations. Use `bun run verify:vp` after
changing runtimes, installed dependencies outside the lockfile, or environment
settings outside the list in [vite.config.ts](./vite.config.ts).

The cache includes each workspace's source and tests, shared configuration,
and the Bun lockfile. Database changes (including migration SQL read by tests)
also invalidate the API and scraper. To inspect the plan without executing
anything, run `bun run vp run --dry-run workspace`. Avoid blanket `--cache`
on package scripts. It bypasses these explicit inputs. Scraping, migration
commands, deployment and scheduled jobs stay outside this workflow.
