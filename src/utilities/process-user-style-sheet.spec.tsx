import { processUserStyleSheet } from "./process-user-style-sheet";

test("can prefix styles with a specific selector", async () => {
  const styles = `
li {
  color: red;
}

* {
  color: blue;
}`;

  expect(await processUserStyleSheet({ selectorScope: ".container" })(styles))
    .toMatchInlineSnapshot(`
    Array [
      ".container li {
      color: red;
    }",
      ".container * {
      color: blue;
    }",
    ]
  `);
});

test("prefixes every selector of a selector list", async () => {
  const [rule] = await processUserStyleSheet({ selectorScope: ".container" })(
    ".foo, body { color: red; }"
  );
  expect(rule).toContain(".container .foo, .container body {");
});

test("removes imports of external style-sheets", async () => {
  expect(
    await processUserStyleSheet({ selectorScope: ".container" })(
      `@import url("https://example.com/style.css"); .foo { color: red; }`
    )
  ).toEqual([".container .foo { color: red; }"]);
});

test("redacts every javascript url", async () => {
  const [rule] = await processUserStyleSheet({ selectorScope: ".container" })(
    ".foo { color: url(javascript:a); color: url(javascript:b); }"
  );
  expect(rule).not.toContain("javascript");
});
