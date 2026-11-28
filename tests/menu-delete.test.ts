import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "@prisma/client";

process.env.DATABASE_URL =
  "postgresql://test:test@127.0.0.1:5432/primaveral_test";
process.env.AUTH_SECRET = "test-only-secret";
process.env.API_KEY_BREVO = "test-only-api-key";
process.env.BREVO_SENDER_EMAIL = "sender@example.test";
process.env.APP_URL = "http://localhost:3000";

const { createCaller } = await import("../src/server/api/root");

const admin = {
  user: {
    id: "admin-id",
    email: "admin@example.test",
    name: "Admin",
    image: null,
    role: "ADMIN" as const,
  },
  expires: new Date(Date.now() + 60_000).toISOString(),
};

function createCallerWithProducts(
  initialOrderItemCount: number,
  options: { addOrderItemOnDelete?: boolean } = {},
) {
  let orderItemCount = initialOrderItemCount;
  let available = true;
  let deleted = false;
  const database = {
    user: {
      findUnique: async () => ({ role: "ADMIN" }),
    },
    orderItem: {
      count: async () => orderItemCount,
    },
    menuItem: {
      update: async ({ data }: { data: { available: boolean } }) => {
        available = data.available;
        return { available };
      },
      delete: async () => {
        if (options.addOrderItemOnDelete) {
          orderItemCount = 1;
          throw new Error("Foreign key constraint failed");
        }
        deleted = true;
        return { id: "c123456789012345678901234" };
      },
    },
  } as unknown as PrismaClient;

  return {
    caller: createCaller({
      db: database,
      headers: new Headers(),
      session: admin,
    }),
    getState: () => ({ available, deleted }),
  };
}

test("deleting a product with orders hides it and preserves the product", async () => {
  const { caller, getState } = createCallerWithProducts(2);

  const result = await caller.menu.deleteMenuItem("c123456789012345678901234");

  assert.deepEqual(result, { status: "archived" });
  assert.deepEqual(getState(), { available: false, deleted: false });
});

test("deleting a product without orders removes it permanently", async () => {
  const { caller, getState } = createCallerWithProducts(0);

  const result = await caller.menu.deleteMenuItem("c123456789012345678901234");

  assert.deepEqual(result, { status: "deleted" });
  assert.deepEqual(getState(), { available: true, deleted: true });
});

test("a concurrent order reference falls back to hiding the product", async () => {
  const { caller, getState } = createCallerWithProducts(0, {
    addOrderItemOnDelete: true,
  });

  const result = await caller.menu.deleteMenuItem("c123456789012345678901234");

  assert.deepEqual(result, { status: "archived" });
  assert.deepEqual(getState(), { available: false, deleted: false });
});
