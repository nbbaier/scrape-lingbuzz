import { defineConfig } from "vite-plus";

function verify(cwd: string) {
  return {
    cwd,
    command: "bun run typecheck && bun run test",
    cache: {
      remote: false,
      env: ["CI", "NODE_ENV", "TZ", "NODE_OPTIONS", "VITEST_*", "VITE_*"],
      // Native tsgo reads and lockfile changes can escape automatic tracking.
      input: [
        { auto: true },
        "bun.lock",
        "package.json",
        "tsconfig*.json",
        "vite*.config.ts",
        ...(cwd === "." ? ["src/**"] : ["packages/db/**", `${cwd}/**`]),
        "!**/node_modules/**",
      ],
    },
  };
}

export default defineConfig({
  run: {
    tasks: {
      "verify-root": verify("."),
      "verify-db": verify("packages/db"),
      "verify-scraper": verify("packages/scraper"),
      "verify-api": verify("apps/api"),
      workspace: {
        command: "bun run check",
        cache: false,
        dependsOn: ["verify-root", "verify-db", "verify-scraper", "verify-api"],
      },
    },
  },
});
