const assert = require("node:assert/strict");
const { test } = require("node:test");
const { extractDate } = require("./generate-blog-dates");

for (const [name, eol] of [["LF", "\n"], ["CRLF", "\r\n"]]) {
  test(`extracts a quoted blog date with ${name} line endings`, () => {
    const post = ["---", "title: Update", 'date: "2026-12-25"', "---", "# Update"].join(eol);
    assert.equal(extractDate(post), "2026-12-25");
  });
}

test("accepts a date as the first frontmatter field", () => {
  assert.equal(extractDate("---\ndate: 2026-12-25\n---\n"), "2026-12-25");
});

test("ignores dates in the Markdown body", () => {
  const post = "---\ntitle: Example\n---\n\n```yaml\ndate: 2026-12-25\n```";
  assert.equal(extractDate(post), null);
});
