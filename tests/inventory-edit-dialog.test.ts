import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const editDialog = await readFile(
  new URL(
    "../src/components/InventoryTable/EditMenuItemDialog.tsx",
    import.meta.url,
  ),
  "utf8",
);

void test("inventory edit dialog stays within the viewport and scrolls its content", () => {
  const contentClassName = editDialog.match(
    /<DialogContent[\s\S]*?className="([^"]+)"/,
  )?.[1];

  assert.ok(
    contentClassName,
    "dialog content should define its layout classes",
  );
  assert.match(contentClassName, /max-h-\[90dvh\]/);
  assert.match(contentClassName, /overflow-y-auto/);
});
