import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { parsePaperPage } from "../src/paper-parser";

// Real pages saved from the site
const readFixture = (name: string): string =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf-8");

const FULL_ABSTRACT_REGEX = /^This squib addresses .* they embed\.$/u;

describe("parsePaperPage", () => {
  test("parses a real paper page", () => {
    const result = parsePaperPage(readFixture("paper.html"), "010638");

    expect(result?.title).toBe("What you see is not what you hear");
    expect(result?.date).toBe("December 2026");
    expect(result?.publishedIn).toBe(
      "Glossa: a journal of general linguistics 11(1)"
    );
    expect(result?.keywords).toEqual([
      "perception",
      "french",
      "semantic objects",
      "syntactic size",
      "syntax",
      "semantics",
    ]);
    expect(result?.abstract).toMatch(FULL_ABSTRACT_REGEX);
    expect(result?.downloads).toBe(6);
    expect(result?.paperUrl).toBe("https://ling.auf.net/lingbuzz/010638");
  });

  test("stores an empty abstract when the page has none", () => {
    const result = parsePaperPage(
      readFixture("paper-no-abstract.html"),
      "008050"
    );

    expect(result?.title).toBe(
      "Distributivity Strengthens Reciprocity and Collectivity Weakens It"
    );
    expect(result?.abstract).toBe("");
  });

  test("keeps text after inline tags and separates words at line breaks", () => {
    const html =
      '<title>T</title><body><div class="heading"><h1>T</h1><span>A</span></div><div class="abstract">In <i>Counterfactuals</i>, Lewis<br><br>noticed</div></body>';
    expect(parsePaperPage(html, "001237")?.abstract).toBe(
      "In Counterfactuals, Lewis noticed"
    );
  });

  test("returns null when title matches the main page title (no paper)", () => {
    const html =
      "<title>lingbuzz - archive of linguistics articles</title><body></body>";
    expect(parsePaperPage(html, "009999")).toBeNull();
  });

  test("returns null when the heading has no authors", () => {
    const html =
      '<title>Paper</title><body><div class="heading"><h1>Only title</h1></div></body>';
    expect(parsePaperPage(html, "001235")).toBeNull();
  });

  test("handles missing optional fields", () => {
    const html =
      '<title>T</title><body><div class="heading"><h1>Minimal Paper</h1><span>Author Name</span></div></body>';
    const result = parsePaperPage(html, "001236");

    expect(result?.title).toBe("Minimal Paper");
    expect(result?.date).toBe("");
    expect(result?.publishedIn).toBe("");
    expect(result?.keywords).toEqual([""]);
    expect(result?.abstract).toBe("");
    expect(result?.downloads).toBe(0);
  });
});
