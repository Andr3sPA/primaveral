import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const details = await readFile(
  new URL("../src/components/menu-item/menu-item-details.tsx", import.meta.url),
  "utf8",
);

void test("product detail thumbnails wrap instead of scrolling horizontally", () => {
  assert.match(details, /className="mt-3 flex flex-wrap gap-3 pb-2"/);
  assert.doesNotMatch(details, /overflow-x-auto/);
});

void test("product detail columns can shrink to fit the viewport", () => {
  assert.match(
    details,
    /lg:grid-cols-\[minmax\(0,1\.08fr\)_minmax\(0,0\.92fr\)\]/,
  );
  assert.match(details, /w-full min-w-0 rounded-full[^"]*whitespace-normal/);
});
