import { JSDOM } from "jsdom";
import { describe, expect, test } from "vitest";
import {
  parseAbstract,
  parseHeading,
  parseTable,
} from "../src/parsing-helpers";

describe("parseHeading", () => {
  const parse = (body: string) =>
    parseHeading(new JSDOM(`<body>${body}</body>`).window.document);

  test("extracts title, authors, and date", () => {
    expect(
      parse(`<div class="heading">
        <h1><a href="#">Title, with a comma</a></h1>
        <span><a>Author One</a></span><span>, <a>Author Two</a></span>
        <br>
        January 2024
      </div>`)
    ).toEqual({
      title: "Title, with a comma",
      authors: ["Author One", "Author Two"],
      date: "January 2024",
    });
  });

  test("keeps an author name containing a comma whole", () => {
    const result = parse(
      '<div class="heading"><h1>T</h1><span>A One, Jr.</span></div>'
    );
    expect(result?.authors).toEqual(["A One, Jr."]);
    expect(result?.date).toBe("");
  });

  test("returns null without a heading or title", () => {
    expect(parse("<div>Nothing</div>")).toBeNull();
    expect(parse('<div class="heading"></div>')).toBeNull();
  });
});

describe("parseTable", () => {
  test("parses table rows into key-value map", () => {
    const html = `
      <html>
        <body>
          <table>
            <tr><td>keywords:</td><td>syntax, semantics</td></tr>
            <tr><td>Published in:</td><td>Linguistic Inquiry</td></tr>
            <tr><td>Downloaded:</td><td>1234 times</td></tr>
          </table>
        </body>
      </html>
    `;
    const document = new JSDOM(html).window.document;
    const result = parseTable(document);

    expect(result.get("keywords")).toBe("syntax, semantics");
    expect(result.get("published in")).toBe("Linguistic Inquiry");
    expect(result.get("downloaded")).toBe("1234 times");
  });

  test("returns empty map when table is missing", () => {
    const html = "<html><body><div>No table</div></body></html>";
    const document = new JSDOM(html).window.document;
    const result = parseTable(document);

    expect(result.size).toBe(0);
  });

  test("handles rows with fewer than 2 cells", () => {
    const html = `
      <html>
        <body>
          <table>
            <tr><td>single cell</td></tr>
            <tr><td>key:</td><td>value</td></tr>
          </table>
        </body>
      </html>
    `;
    const document = new JSDOM(html).window.document;
    const result = parseTable(document);

    expect(result.size).toBe(1);
    expect(result.get("key")).toBe("value");
  });

  test("strips colon from keys", () => {
    const html = `
      <html>
        <body>
          <table>
            <tr><td>Format:</td><td>PDF</td></tr>
          </table>
        </body>
      </html>
    `;
    const document = new JSDOM(html).window.document;
    const result = parseTable(document);

    expect(result.get("format")).toBe("PDF");
  });

  test("trims whitespace from keys and values", () => {
    const html = `
      <html>
        <body>
          <table>
            <tr><td>  key:  </td><td>  value  </td></tr>
          </table>
        </body>
      </html>
    `;
    const document = new JSDOM(html).window.document;
    const result = parseTable(document);

    expect(result.get("key")).toBe("value");
  });
});

describe("parseAbstract", () => {
  test("replaces double quotes with single quotes", () => {
    const input = 'This is a "quoted" word.';
    const result = parseAbstract(input);
    expect(result).toBe("This is a 'quoted' word.");
  });

  test("replaces newlines with spaces", () => {
    const input = "Line one\nLine two\nLine three";
    const result = parseAbstract(input);
    expect(result).toBe("Line one Line two Line three");
  });

  test("collapses multiple spaces", () => {
    const input = "Word    with    many    spaces";
    const result = parseAbstract(input);
    expect(result).toBe("Word with many spaces");
  });

  test("handles combined formatting issues", () => {
    const input = 'This   is   "a"\n\ntest   abstract';
    const result = parseAbstract(input);
    expect(result).toBe("This is 'a' test abstract");
  });

  test("handles empty string", () => {
    const result = parseAbstract("");
    expect(result).toBe("");
  });

  test("handles string with only whitespace", () => {
    const input = "   \n\n   ";
    const result = parseAbstract(input);
    expect(result).toBe("");
  });
});
