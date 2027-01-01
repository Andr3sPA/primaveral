import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import type { PrismaClient, Role } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import {
  getPublicErrorMessage,
  getSafeErrorMetadata,
} from "../src/server/api/error-messages";
import { accountActionUrl } from "../src/server/auth/account-tokens";
import { runVercelBuild } from "../scripts/vercel-build.mjs";
import { z } from "zod";

process.env.DATABASE_URL =
  "postgresql://test:test@127.0.0.1:5432/primaveral_test";
process.env.AUTH_SECRET = "test-only-secret";
process.env.API_KEY_BREVO = "test-only-api-key";
process.env.BREVO_SENDER_EMAIL = "sender@example.test";
process.env.APP_URL = "http://localhost:3000";
process.env.WOMPI_LLAVE_PUBLICA = "pub_test_example";
process.env.WOMPI_LLAVE_PRIVADA = "prv_test_example";
process.env.WOMPI_EVENTOS = "test_events_example";
process.env.WOMPI_INTEGRIDAD = "test_integrity_example";
process.env.WOMPI_REDIRECT_URL =
  "https://preview.example.test/checkout/resultado";
process.env.VERCEL_ENV = "preview";
process.env.WOMPI_LIVE_PAYMENTS_ENABLED = "false";

const testShipping = {
  shippingRateId: "c000000000000000000000000",
  quotedShippingCost: 2,
};

const { createCaller } = await import("../src/server/api/root");
const { createOrderInputSchema } = await import(
  "../src/server/api/routers/order"
);
const { productInputSchema } = await import("../src/server/api/routers/menu");

type TestUser = {
  id: string;
  email: string;
  password: string | null;
  emailVerified: Date | null;
  name: string | null;
  phone: string | null;
  address: string | null;
  municipality: string | null;
  department: string | null;
  role: Role;
};

function createMemoryDatabase(
  options: {
    userAddressColumnsPresent?: boolean;
    paymentStatus?: string;
    productPrice?: number | null;
  } = {},
) {
  const userAddressColumnsPresent = options.userAddressColumnsPresent ?? true;
  const users = new Map<string, TestUser>();
  const verificationTokens: Array<{
    identifier: string;
    token: string;
    expires: Date;
  }> = [];
  const linkedAccounts = new Set<string>();
  type TestProduct = {
    id: string;
    name: string;
    image: string;
    currency: string;
    price: number | null;
    weightGrams: number;
    stock: number;
    available: boolean;
    fulfillmentType: "READY_TO_SHIP" | "SOURCED_TO_ORDER";
    leadTimeDays: number;
  };
  const products = new Map<string, TestProduct>([
    [
      "c123456789012345678901234",
      {
        id: "c123456789012345678901234",
        name: "Blusa",
        image: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
        currency: "$",
        price: options.productPrice === undefined ? 25 : options.productPrice,
        weightGrams: 500,
        stock: 5,
        available: true,
        fulfillmentType: "READY_TO_SHIP",
        leadTimeDays: 0,
      },
    ],
  ]);
  const orders: Array<Record<string, unknown>> = [];
  let nextUserId = 1;

  let database: Record<string, unknown>;
  database = {
    user: {
      findUnique: async ({
        where,
        select,
      }: {
        where: { email?: string; id?: string };
        select?: Partial<Record<keyof TestUser, boolean>>;
      }) => {
        if (
          !userAddressColumnsPresent &&
          (!select || "municipality" in select || "department" in select)
        ) {
          throw Object.assign(
            new Error('The column "User.municipality" does not exist.'),
            { code: "P2022" },
          );
        }
        return (
          [...users.values()].find(
            (user) =>
              (where.email !== undefined && user.email === where.email) ||
              (where.id !== undefined && user.id === where.id),
          ) ?? null
        );
      },
      findUniqueOrThrow: async ({
        where,
        select,
      }: {
        where: { id: string };
        select?: Partial<Record<keyof TestUser, boolean>>;
      }) => {
        if (
          !userAddressColumnsPresent &&
          (!select || "municipality" in select || "department" in select)
        ) {
          throw Object.assign(
            new Error('The column "User.municipality" does not exist.'),
            { code: "P2022" },
          );
        }
        const user = [...users.values()].find(
          (candidate) => candidate.id === where.id,
        );
        if (!user) throw new Error("User not found");
        return user;
      },
      create: async ({
        data,
        select,
      }: {
        data: Partial<TestUser> & { email: string };
        select?: Partial<Record<keyof TestUser, boolean>>;
      }) => {
        if (
          !userAddressColumnsPresent &&
          (!select || "municipality" in select || "department" in select)
        ) {
          throw Object.assign(
            new Error('The column "User.municipality" does not exist.'),
            { code: "P2022" },
          );
        }
        const user: TestUser = {
          id: `user-${nextUserId++}`,
          email: data.email,
          password: data.password ?? null,
          emailVerified: null,
          name: data.name ?? null,
          phone: data.phone ?? null,
          address: null,
          municipality: null,
          department: null,
          role: "CLIENT",
        };
        users.set(user.email, user);
        return user;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { email?: string; id?: string; password?: string | null };
        data: Partial<TestUser>;
      }) => {
        const user = [...users.values()].find(
          (candidate) =>
            (where.email !== undefined && candidate.email === where.email) ||
            (where.id !== undefined &&
              candidate.id === where.id &&
              (where.password === undefined ||
                candidate.password === where.password)),
        );
        if (!user) return { count: 0 };
        Object.assign(user, data);
        return { count: 1 };
      },
      update: async ({
        where,
        data,
        select,
      }: {
        where: { id: string };
        data: Partial<TestUser>;
        select?: Partial<Record<keyof TestUser, boolean>>;
      }) => {
        if (
          !userAddressColumnsPresent &&
          (!select || "municipality" in select || "department" in select)
        ) {
          throw Object.assign(
            new Error('The column "User.municipality" does not exist.'),
            { code: "P2022" },
          );
        }
        const user = [...users.values()].find(
          (candidate) => candidate.id === where.id,
        );
        if (!user) throw new Error("User not found");
        if (
          !userAddressColumnsPresent &&
          ("municipality" in data || "department" in data)
        ) {
          throw Object.assign(
            new Error('The column "User.municipality" does not exist.'),
            { code: "P2022" },
          );
        }
        Object.assign(user, data);
        if (select && !("municipality" in select)) {
          return {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            address: user.address,
          };
        }
        return user;
      },
    },
    account: {
      findFirst: async ({
        where,
      }: {
        where: { userId: string; provider: string };
      }) =>
        linkedAccounts.has(`${where.userId}:${where.provider}`)
          ? { id: "linked-google-account" }
          : null,
    },
    verificationToken: {
      deleteMany: async ({
        where,
      }: {
        where: { identifier?: string; token?: string };
      }) => {
        const before = verificationTokens.length;
        for (let index = verificationTokens.length - 1; index >= 0; index--) {
          const item = verificationTokens[index]!;
          if (
            (where.identifier === undefined ||
              item.identifier === where.identifier) &&
            (where.token === undefined || item.token === where.token)
          ) {
            verificationTokens.splice(index, 1);
          }
        }
        return { count: before - verificationTokens.length };
      },
      create: async ({
        data,
      }: {
        data: (typeof verificationTokens)[number];
      }) => {
        verificationTokens.push(data);
        return data;
      },
      findUnique: async ({ where }: { where: { token: string } }) =>
        verificationTokens.find((item) => item.token === where.token) ?? null,
      findFirst: async ({
        where,
      }: {
        where: {
          identifier: string;
          expires: { gt: Date };
        };
      }) =>
        verificationTokens.find(
          (item) =>
            item.identifier === where.identifier &&
            item.expires > where.expires.gt,
        ) ?? null,
    },
    menuItem: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in
          .map((id) => products.get(id))
          .filter((product) => product?.available),
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; stock: { gte: number } };
        data: { stock: { decrement: number } };
      }) => {
        const product = products.get(where.id);
        if (!product || product.stock < where.stock.gte) return { count: 0 };
        product.stock -= data.stock.decrement;
        return { count: 1 };
      },
    },
    shippingRate: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === testShipping.shippingRateId
          ? {
              id: testShipping.shippingRateId,
              packageWeightGrams: 0,
              destinationMunicipality: "Bogotá",
              destinationDepartment: "Cundinamarca",
              minWeightGrams: 1,
              maxWeightGrams: 100000,
              cost: 1,
              marginPercent: 20,
              active: true,
            }
          : null,
      findMany: async () => [],
    },
    shippingSettings: {
      findUnique: async () => ({
        id: "primary",
        defaultGarmentWeightGrams: 500,
        defaultPackageWeightGrams: 200,
        marginPercent: 20,
      }),
    },
    order: {
      create: async ({
        data,
        select,
      }: {
        data: Record<string, unknown>;
        select?: Record<string, boolean>;
      }) => {
        const orderItems = data.orderItems as {
          create: Array<{
            menuItemId: string;
            quantity: number;
            subtotal: number;
            fulfillmentType: "READY_TO_SHIP" | "SOURCED_TO_ORDER";
            leadTimeDays: number;
          }>;
        };
        const paymentCreate = (
          data.payment as { create: Record<string, unknown> } | undefined
        )?.create;
        const order = {
          id: `c${String(orders.length + 1).padStart(24, "0")}`,
          status: "PENDING",
          createdAt: new Date(),
          ...data,
          payment: paymentCreate
            ? {
                ...paymentCreate,
                status: options.paymentStatus ?? paymentCreate.status,
              }
            : null,
          orderItems: orderItems.create.map((item) => ({
            id: `${orders.length + 1}-${item.menuItemId}`,
            quantity: item.quantity,
            subtotal: item.subtotal,
            fulfillmentType: item.fulfillmentType,
            leadTimeDays: item.leadTimeDays,
            menuItem: {
              id: item.menuItemId,
              name: products.get(item.menuItemId)?.name ?? "Producto",
              image: products.get(item.menuItemId)?.image ?? null,
              currency: products.get(item.menuItemId)?.currency ?? "$",
            },
          })),
        };
        orders.push(order);
        if (!select) return order;
        const orderFields: Record<string, unknown> = Object.assign({}, order);
        return Object.fromEntries(
          Object.keys(select).map((field) => [field, orderFields[field]]),
        );
      },
      findUnique: async ({
        where,
      }: {
        where: { id?: string; trackingToken?: string };
      }) => {
        const order =
          orders.find(
            (candidate) =>
              (where.id !== undefined && candidate.id === where.id) ||
              (where.trackingToken !== undefined &&
                candidate.trackingToken === where.trackingToken),
          ) ?? null;
        if (!order || where.trackingToken === undefined) return order;
        return {
          id: order.id,
          status: order.status,
          createdAt: order.createdAt,
          total: order.total,
          orderItems: order.orderItems,
        };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: {
          id?: string;
          status?: string;
          userId?: string | null;
          guestEmail?: string;
        };
        data: Record<string, unknown>;
      }) => {
        const matchingOrders = orders.filter(
          (order) =>
            (where.id === undefined || order.id === where.id) &&
            (where.status === undefined || order.status === where.status) &&
            (where.userId === undefined ||
              (where.userId === null
                ? order.userId === null || order.userId === undefined
                : order.userId === where.userId)) &&
            (where.guestEmail === undefined ||
              order.guestEmail === where.guestEmail),
        );
        matchingOrders.forEach((order) => Object.assign(order, data));
        return { count: matchingOrders.length };
      },
      findMany: async ({ where }: { where: { userId: string } }) =>
        orders.filter((order) => order.userId === where.userId),
    },
    $transaction: async <T>(callback: (transaction: unknown) => Promise<T>) =>
      callback(database),
  };

  return {
    database: database as unknown as PrismaClient,
    users,
    verificationTokens,
    orders,
    products,
    linkedAccounts,
  };
}

function createContext(db: PrismaClient, user?: TestUser) {
  return {
    db,
    headers: new Headers(),
    session: user
      ? {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            image: null,
            role: user.role,
          },
          expires: new Date(Date.now() + 60_000).toISOString(),
        }
      : null,
  };
}

function emailToken(email: { htmlContent: string }) {
  const match = email.htmlContent.match(/href="([^"]+)"/);
  assert.ok(match?.[1], "the mocked email includes an account action link");
  return new URL(match[1]).searchParams.get("token")!;
}

test("account email links use only the explicit canonical APP_URL", () => {
  const previous = {
    APP_URL: process.env.APP_URL,
    AUTH_URL: process.env.AUTH_URL,
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    VERCEL_URL: process.env.VERCEL_URL,
    NODE_ENV: process.env.NODE_ENV,
  };

  try {
    Reflect.set(process.env, "NODE_ENV", "production");
    process.env.APP_URL = "https://shop.example.test";
    process.env.AUTH_URL = "https://auth.example.test";
    process.env.NEXTAUTH_URL = "https://nextauth.example.test";
    process.env.VERCEL_URL = "preview-123.example.test";

    const verification = new URL(
      accountActionUrl("verification", "token&with=special chars"),
    );
    assert.equal(verification.origin, "https://shop.example.test");
    assert.equal(verification.pathname, "/user/verify-email");
    assert.equal(
      verification.searchParams.get("token"),
      "token&with=special chars",
    );

    const reset = new URL(accountActionUrl("password-reset", "reset-token"));
    assert.equal(reset.origin, "https://shop.example.test");
    assert.equal(reset.pathname, "/user/reset-password");

    process.env.APP_URL = "";
    assert.throws(
      () => accountActionUrl("verification", "token"),
      /APP_URL is required/i,
      "production never falls back to deployment or auth hostnames",
    );
    process.env.APP_URL = "https://shop.example.test/nested";
    assert.throws(
      () => accountActionUrl("verification", "token"),
      /canonical HTTP\(S\) origin/i,
    );
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("product delivery estimates accept 30+ calendar days up to the configured limit", () => {
  const product = productInputSchema.parse({
    name: "Prenda por encargo",
    price: 25000,
    productGroup: "BORDADOS",
    embroiderySubgroup: "BLUSAS",
    fulfillmentType: "SOURCED_TO_ORDER",
    leadTimeDays: 45,
  });

  assert.equal(product.leadTimeDays, 45);
  assert.equal(
    productInputSchema.safeParse({
      name: "Plazo fuera del límite",
      price: 25000,
      productGroup: "BORDADOS",
      embroiderySubgroup: "BLUSAS",
      fulfillmentType: "SOURCED_TO_ORDER",
      leadTimeDays: 366,
    }).success,
    false,
  );
});

test("product groups require exactly one embroidery subgroup only for Bordados", () => {
  const validEmbroidered = productInputSchema.safeParse({
    name: "Blusa bordada",
    price: 25000,
    productGroup: "BORDADOS",
    embroiderySubgroup: "BLUSAS",
  });
  const validNonEmbroidered = productInputSchema.safeParse({
    name: "Camisa lisa",
    price: 25000,
    productGroup: "NO_BORDADOS",
    embroiderySubgroup: null,
  });

  assert.equal(validEmbroidered.success, true);
  assert.equal(validNonEmbroidered.success, true);
  assert.equal(
    productInputSchema.safeParse({
      name: "Sin grupo",
      price: 25000,
    }).success,
    false,
  );
  assert.equal(
    productInputSchema.safeParse({
      name: "Bordado sin subgrupo",
      price: 25000,
      productGroup: "BORDADOS",
      embroiderySubgroup: null,
    }).success,
    false,
  );
  assert.equal(
    productInputSchema.safeParse({
      name: "No bordado con subgrupo",
      price: 25000,
      productGroup: "NO_BORDADOS",
      embroiderySubgroup: "BLUSAS",
    }).success,
    false,
  );
});

test("the complete account and checkout flow works with an in-memory database and mocked mail", async () => {
  const {
    database,
    users,
    verificationTokens,
    orders,
    products,
    linkedAccounts,
  } = createMemoryDatabase();
  const sentEmails: Array<{
    htmlContent: string;
    textContent: string;
    subject: string;
    to: Array<{ email: string }>;
  }> = [];
  const previousEmailEnv = {
    APP_URL: process.env.APP_URL,
    VERCEL_URL: process.env.VERCEL_URL,
    NODE_ENV: process.env.NODE_ENV,
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), "https://api.brevo.com/v3/smtp/email");
    const email = JSON.parse(String(init?.body)) as (typeof sentEmails)[number];
    if (email.to[0]?.email === "primaveralbordados@gmail.com") {
      assert.ok(orders.length > 0, "order notification follows persistence");
    }
    sentEmails.push(email);
    return new Response(null, { status: 201 });
  };

  try {
    process.env.APP_URL = "https://primaveral.example.test";
    process.env.VERCEL_URL = "preview-123.example.test";
    Reflect.set(process.env, "NODE_ENV", "production");

    const caller = createCaller(createContext(database));
    const email = "customer@example.test";
    const password = "TestPassword1!";
    const registration = await caller.user.registerUser({
      email,
      password,
      name: "Cliente de prueba",
    });
    assert.match(registration.message, /recibirás un mensaje/i);
    assert.equal(users.get(email)?.emailVerified, null);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0]?.to[0]?.email, email);
    const verificationLink = new URL(
      sentEmails[0]!.htmlContent.match(/href="([^"]+)"/)![1]!,
    );
    assert.equal(verificationLink.origin, "https://primaveral.example.test");
    assert.equal(verificationLink.pathname, "/user/verify-email");
    assert.notEqual(verificationLink.host, process.env.VERCEL_URL);
    assert.match(sentEmails[0]!.htmlContent, /Confirmar mi correo/);
    assert.match(sentEmails[0]!.htmlContent, /Primaveral/);
    assert.match(sentEmails[0]!.htmlContent, /vence en 24 horas/i);
    assert.doesNotMatch(
      sentEmails[0]!.htmlContent.replace(/href="[^"]+"/g, ""),
      /https?:\/\/|preview-123/,
    );
    assert.equal(
      sentEmails[0]!.htmlContent
        .replace(/<[^>]*>/g, " ")
        .includes(verificationLink.searchParams.get("token")!),
      false,
      "the verification token appears only in the button destination",
    );
    assert.match(
      sentEmails[0]!.textContent,
      /https:\/\/primaveral\.example\.test\/user\/verify-email/,
    );
    const user = users.get(email)!;
    await caller.user.registerUser({ email, password });
    assert.equal(users.size, 1, "duplicate registration keeps the same user");
    assert.equal(
      sentEmails.length,
      1,
      "duplicate registration respects cooldown",
    );

    await assert.rejects(
      caller.user.verifyEmail({ token: "invalid-token" }),
      /no funciona o ya venció/i,
    );
    assert.equal(
      await caller.user.authenticateUser({ email, password }),
      null,
      "unverified users cannot log in",
    );
    const verified = await caller.user.verifyEmail({
      token: emailToken(sentEmails[0]!),
    });
    assert.match(verified.message, /correo quedó confirmado/i);
    assert.equal(
      verified.user.id,
      user.id,
      "the single-use verification result can establish the user's session",
    );
    await assert.rejects(
      caller.user.verifyEmail({ token: emailToken(sentEmails[0]!) }),
      /no funciona o ya venció/i,
      "verification links are single use",
    );
    assert.ok(user.emailVerified);
    assert.equal(
      (await caller.user.authenticateUser({ email, password }))?.id,
      user.id,
    );
    assert.equal(
      await caller.user.authenticateUser({
        email,
        password: "WrongPassword1!",
      }),
      null,
    );

    const pendingEmail = "pending@example.test";
    await caller.user.registerUser({ email: pendingEmail, password });
    const resendMessage = await caller.user.requestEmailVerification({
      email: pendingEmail,
    });
    assert.match(resendMessage.message, /pendiente de confirmación/i);
    assert.equal(sentEmails.length, 2, "cooldown avoids a duplicate email");
    const pendingToken = verificationTokens.find((item) =>
      item.identifier.endsWith(pendingEmail),
    )!;
    pendingToken.expires = new Date(Date.now() - 1);
    await caller.user.requestEmailVerification({ email: pendingEmail });
    assert.equal(sentEmails.length, 3, "an expired cooldown permits a resend");
    assert.equal(
      new URL(sentEmails[2]!.htmlContent.match(/href="([^"]+)"/)![1]!).origin,
      "https://primaveral.example.test",
    );
    await caller.user.verifyEmail({
      token: emailToken(sentEmails[2]!),
    });

    const resetResponse = await caller.user.requestPasswordReset({ email });
    const unknownResetResponse = await caller.user.requestPasswordReset({
      email: "unknown@example.test",
    });
    assert.deepEqual(resetResponse, unknownResetResponse);
    assert.equal(sentEmails.length, 4);
    const resetLink = new URL(
      sentEmails[3]!.htmlContent.match(/href="([^"]+)"/)![1]!,
    );
    assert.equal(resetLink.origin, "https://primaveral.example.test");
    assert.equal(resetLink.pathname, "/user/reset-password");
    assert.match(sentEmails[3]!.htmlContent, /Cambiar mi contraseña/);
    assert.match(sentEmails[3]!.htmlContent, /vence en 1 hora/i);
    assert.doesNotMatch(
      sentEmails[3]!.htmlContent.replace(/href="[^"]+"/g, ""),
      /https?:\/\/|preview-123/,
    );
    assert.equal(
      sentEmails[3]!.htmlContent
        .replace(/<[^>]*>/g, " ")
        .includes(resetLink.searchParams.get("token")!),
      false,
      "the reset token appears only in the button destination",
    );
    await assert.rejects(
      caller.user.resetPassword({
        token: "invalid-token",
        password: "NewPassword2!",
      }),
      /no funciona o ya venció/i,
    );
    await caller.user.resetPassword({
      token: emailToken(sentEmails[3]!),
      password: "NewPassword2!",
    });
    await assert.rejects(
      caller.user.resetPassword({
        token: emailToken(sentEmails[3]!),
        password: "AnotherPassword3!",
      }),
      /no funciona o ya venció/i,
      "password-reset links are single use",
    );
    assert.equal(
      await caller.user.authenticateUser({ email, password }),
      null,
      "the old password stops working after reset",
    );
    assert.equal(
      (
        await caller.user.authenticateUser({
          email,
          password: "NewPassword2!",
        })
      )?.id,
      user.id,
    );
    const googleOnlyUser: TestUser = {
      id: "google-only-user",
      email: "google-only@example.test",
      password: null,
      emailVerified: new Date(),
      name: "Cuenta Google",
      phone: null,
      address: null,
      municipality: null,
      department: null,
      role: "CLIENT",
    };
    users.set(googleOnlyUser.email, googleOnlyUser);
    const googleOnlyCaller = createCaller(
      createContext(database, googleOnlyUser),
    );
    assert.deepEqual(await googleOnlyCaller.user.getAuthenticationMethods(), {
      hasPassword: false,
      googleLinked: false,
    });
    linkedAccounts.add(`${googleOnlyUser.id}:google`);
    assert.deepEqual(
      await googleOnlyCaller.user.getAuthenticationMethods(),
      { hasPassword: false, googleLinked: true },
      "a linked Google account is reported without exposing provider tokens",
    );
    await googleOnlyCaller.user.setPassword({
      password: "GooglePassword1!",
    });
    assert.equal(
      (await googleOnlyCaller.user.getAuthenticationMethods()).hasPassword,
      true,
    );
    assert.equal(
      (
        await googleOnlyCaller.user.authenticateUser({
          email: googleOnlyUser.email,
          password: "GooglePassword1!",
        })
      )?.id,
      googleOnlyUser.id,
      "a Google-only account can create a password without replacing profile data",
    );
    await assert.rejects(
      googleOnlyCaller.user.setPassword({
        password: "AnotherPassword2!",
      }),
      /ya tiene una contraseña/i,
      "setting a password cannot overwrite an existing one",
    );

    const accountCaller = createCaller(createContext(database, user));
    const updatedProfile = await accountCaller.user.updateProfile({
      name: "Cliente actualizado",
      phone: "3001234567",
      address: "Calle 10 # 20-30",
      municipality: "Bogotá",
      department: "Cundinamarca",
    });
    assert.equal(updatedProfile.municipality, "Bogotá");
    assert.equal(
      (await accountCaller.user.getProfile()).department,
      "Cundinamarca",
    );

    const orderInput = {
      ...testShipping,
      items: [{ productId: "c123456789012345678901234", quantity: 1 }],
      address: "Calle 10 # 20-30",
      municipality: "Bogotá",
      department: "Cundinamarca",
    };
    const sourcedProduct = products.get("c123456789012345678901234")!;
    sourcedProduct.fulfillmentType = "SOURCED_TO_ORDER";
    sourcedProduct.leadTimeDays = 45;
    await assert.rejects(
      caller.order.createNew(orderInput),
      /correo electrónico es obligatorio/i,
    );
    await assert.rejects(
      caller.order.createNew({
        ...orderInput,
        email: "guest@example.test",
      }),
      /teléfono móvil es obligatorio/i,
    );
    const guestOrder = await caller.order.createNew({
      ...orderInput,
      email: "guest@example.test",
      name: "Cliente invitado",
      phone: "3105551234",
    });
    assert.equal(guestOrder.guestEmail, "guest@example.test");
    assert.equal(guestOrder.userId, undefined);
    assert.equal(guestOrder.paymentMethod, "WOMPI_SANDBOX");
    assert.equal(guestOrder.shippingCost, testShipping.quotedShippingCost);
    assert.equal(guestOrder.total, 27);
    assert.equal(guestOrder.wompiCheckout?.amountInCents, 2700);
    assert.equal("shippingWeightGrams" in guestOrder, false);
    const guestOrderItems = orders[0]?.orderItems as
      | Array<{
          fulfillmentType: string;
          leadTimeDays: number;
        }>
      | undefined;
    assert.equal(guestOrderItems?.[0]?.leadTimeDays, 45);
    assert.equal(guestOrderItems?.[0]?.fulfillmentType, "SOURCED_TO_ORDER");
    sourcedProduct.leadTimeDays = 60;
    assert.equal(
      guestOrderItems?.[0]?.leadTimeDays,
      45,
      "delivery estimate is preserved from the time of purchase",
    );
    const registeredOrder = await accountCaller.order.createNew({
      ...orderInput,
      saveAddress: true,
    });
    assert.equal(registeredOrder.userId, user.id);
    assert.equal(user.municipality, "Bogotá");
    assert.equal(orders.length, 2);
    assert.equal(sentEmails.length, 8);
    const guestOrderNotification = sentEmails.find(
      (email) =>
        email.to[0]?.email === "primaveralbordados@gmail.com" &&
        email.subject.includes(guestOrder.id),
    )!;
    assert.equal(
      guestOrderNotification.to[0]?.email,
      "primaveralbordados@gmail.com",
    );
    assert.match(
      guestOrderNotification.subject,
      new RegExp(`Nuevo pedido ${guestOrder.id}`),
    );
    assert.match(guestOrderNotification.textContent, /Cliente invitado/);
    assert.match(guestOrderNotification.textContent, /guest@example\.test/);
    assert.match(guestOrderNotification.textContent, /3105551234/);
    assert.match(guestOrderNotification.textContent, /Calle 10 # 20-30/);
    assert.match(guestOrderNotification.textContent, /Bogotá/);
    assert.match(guestOrderNotification.textContent, /Cundinamarca/);
    assert.match(guestOrderNotification.textContent, /1 × Blusa/);
    assert.match(
      guestOrderNotification.textContent,
      /entrega estimada: 45 días/,
    );
    assert.match(guestOrderNotification.textContent, /Total de productos:.*25/);
    assert.match(guestOrderNotification.htmlContent, /<h1[^>]*>Nuevo pedido/);
    const guestTrackingUrl = new URL(
      guestOrder.trackingUrl!,
      "https://primaveral.example.test",
    );
    const guestTrackingToken = guestTrackingUrl.searchParams.get("token")!;
    assert.notEqual(
      (orders[0] as Record<string, unknown>).trackingToken,
      guestTrackingToken,
      "the database stores only the tracking token digest",
    );
    assert.equal(guestTrackingUrl.pathname, "/orders/track");
    const guestConfirmation = sentEmails.find(
      (email) => email.to[0]?.email === "guest@example.test",
    )!;
    assert.match(guestConfirmation.textContent, /estado de tu pedido/);
    assert.match(
      guestConfirmation.textContent,
      /https:\/\/primaveral\.example\.test\/orders\/track\?token=/,
    );
    const publicTracking = await caller.order.getGuestOrderTracking({
      token: guestTrackingToken,
    });
    assert.equal(publicTracking?.id, guestOrder.id);
    assert.equal(publicTracking?.orderItems[0]?.menuItem.name, "Blusa");
    assert.equal(publicTracking?.orderItems[0]?.leadTimeDays, 45);
    assert.equal(
      "guestEmail" in (publicTracking ?? {}),
      false,
      "public tracking never exposes customer contact details",
    );
    assert.equal(
      await caller.order.getGuestOrderTracking({
        token: "invalid-token-123456",
      }),
      null,
    );

    orders.push({
      id: "another-users-order",
      userId: "another-user",
      status: "DELIVERED",
      createdAt: new Date(),
      total: 99,
      orderItems: [],
    });
    const myOrders = await accountCaller.user.getMyOrders();
    assert.equal(myOrders.length, 1);
    assert.equal(myOrders[0]?.id, registeredOrder.id);
    assert.equal(myOrders[0]?.status, "PENDING");
    assert.equal(myOrders[0]?.orderItems[0]?.menuItem.name, "Blusa");
    assert.equal(
      myOrders[0]?.orderItems[0]?.menuItem.image,
      "https://res.cloudinary.com/demo/image/upload/sample.jpg",
    );
    assert.equal(myOrders[0]?.orderItems[0]?.subtotal, 25);
    const registeredOrderNotification = sentEmails.find(
      (email) =>
        email.to[0]?.email === "primaveralbordados@gmail.com" &&
        email.subject.includes(registeredOrder.id),
    )!;
    assert.match(
      registeredOrderNotification.textContent,
      /customer@example\.test/,
    );
    assert.match(
      registeredOrderNotification.textContent,
      /Cliente actualizado/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(previousEmailEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("guest tracking stays private until email verification associates the order", async () => {
  const { database, users, orders } = createMemoryDatabase();
  const sentEmails: Array<{
    htmlContent: string;
    subject: string;
    textContent: string;
    to: Array<{ email: string }>;
  }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    sentEmails.push(
      JSON.parse(String(init?.body)) as (typeof sentEmails)[number],
    );
    return new Response(null, { status: 201 });
  };

  try {
    const caller = createCaller(createContext(database));
    const guestOrder = await caller.order.createNew({
      items: [{ productId: "c123456789012345678901234", quantity: 1 }],
      address: "Calle 10 # 20-30",
      municipality: "Bogotá",
      department: "Cundinamarca",
      phone: "3105551234",
      email: "  Customer@Example.test ",
      ...testShipping,
    });
    assert.equal(guestOrder.guestEmail, "customer@example.test");
    const token = new URL(
      guestOrder.trackingUrl!,
      "https://primaveral.example.test",
    ).searchParams.get("token")!;
    const pendingTracking = await caller.order.getGuestOrderTracking({ token });
    assert.equal(pendingTracking?.id, guestOrder.id);
    assert.equal(orders[0]?.userId, undefined);

    await caller.user.registerUser({
      email: "CUSTOMER@example.test",
      password: "TestPassword1!",
    });
    const account = users.get("customer@example.test")!;
    const unverifiedAccountCaller = createCaller(
      createContext(database, account),
    );
    assert.deepEqual(await unverifiedAccountCaller.user.getMyOrders(), []);
    assert.equal(
      await caller.user.authenticateUser({
        email: "CUSTOMER@example.test",
        password: "TestPassword1!",
      }),
      null,
    );

    const verificationEmail = sentEmails.find((email) =>
      email.subject.includes("Confirma tu correo"),
    )!;
    const tokenFromEmail = new URL(
      verificationEmail.htmlContent.match(/href="([^"]+)"/)![1]!,
    ).searchParams.get("token")!;
    await caller.user.verifyEmail({ token: tokenFromEmail });

    assert.equal(orders[0]?.userId, account.id);
    const verifiedAccountCaller = createCaller(
      createContext(database, account),
    );
    const accountOrders = await verifiedAccountCaller.user.getMyOrders();
    assert.equal(accountOrders.length, 1);
    assert.equal(accountOrders[0]?.id, guestOrder.id);
    assert.equal(
      (await caller.order.getGuestOrderTracking({ token }))?.id,
      guestOrder.id,
      "verification does not invalidate the original guest tracking link",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("order status emails go to the customer only after a real status change", async () => {
  const { database, users, orders } = createMemoryDatabase({
    paymentStatus: "PAID",
  });
  const emails: Array<{
    subject: string;
    textContent: string;
    to: Array<{ email: string }>;
  }> = [];
  const statusesAtEmail: Array<string | undefined> = [];
  let shouldFailStatusEmail = false;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    const email = JSON.parse(String(init?.body)) as (typeof emails)[number];
    if (email.subject.startsWith("Actualización")) {
      const currentStatus = orders[0]?.status;
      statusesAtEmail.push(
        typeof currentStatus === "string" ? currentStatus : undefined,
      );
    }
    emails.push(email);
    if (email.subject.startsWith("Actualización") && shouldFailStatusEmail) {
      throw new Error("Brevo unavailable");
    }
    return new Response(null, { status: 201 });
  };
  const admin: TestUser = {
    id: "admin-1",
    email: "admin@example.test",
    password: "unused",
    emailVerified: new Date(),
    name: "Admin",
    phone: null,
    address: null,
    municipality: null,
    department: null,
    role: "ADMIN",
  };
  users.set(admin.email, admin);

  try {
    const caller = createCaller(createContext(database));
    const order = await caller.order.createNew({
      items: [{ productId: "c123456789012345678901234", quantity: 1 }],
      address: "Calle 10 # 20-30",
      municipality: "Bogotá",
      department: "Cundinamarca",
      phone: "3105551234",
      email: "cliente@example.test",
      ...testShipping,
    });
    const adminCaller = createCaller(createContext(database, admin));
    await adminCaller.order.updateOrderStatus({
      orderId: order.id,
      status: "PREPARING",
    });
    const firstStatusEmail = emails.find((email) =>
      email.subject.startsWith("Actualización"),
    )!;
    assert.equal(firstStatusEmail.to[0]?.email, "cliente@example.test");
    assert.match(firstStatusEmail.textContent, /En preparación/);
    assert.match(firstStatusEmail.textContent, /\/orders\/track\?token=/);
    await adminCaller.order.updateOrderStatus({
      orderId: order.id,
      status: "PREPARING",
    });
    assert.equal(
      emails.filter((email) => email.subject.startsWith("Actualización"))
        .length,
      1,
      "repeating the current status does not send another email",
    );
    shouldFailStatusEmail = true;
    await adminCaller.order.updateOrderStatus({
      orderId: order.id,
      status: "READY",
    });
    assert.equal(
      emails.filter((email) => email.subject.startsWith("Actualización"))
        .length,
      2,
    );
    assert.equal(orders[0]?.status, "READY");
    assert.deepEqual(statusesAtEmail, ["PREPARING", "READY"]);

    shouldFailStatusEmail = false;
    const customer: TestUser = {
      id: "customer-1",
      email: "cuenta@example.test",
      password: "unused",
      emailVerified: new Date(),
      name: "Cliente",
      phone: null,
      address: null,
      municipality: null,
      department: null,
      role: "CLIENT",
    };
    users.set(customer.email, customer);
    const registeredCaller = createCaller(createContext(database, customer));
    const registeredOrder = await registeredCaller.order.createNew({
      items: [{ productId: "c123456789012345678901234", quantity: 1 }],
      address: "Calle 10 # 20-30",
      municipality: "Bogotá",
      department: "Cundinamarca",
      ...testShipping,
    });
    await adminCaller.order.updateOrderStatus({
      orderId: registeredOrder.id,
      status: "PREPARING",
    });
    const registeredStatusEmail = emails.find(
      (email) =>
        email.subject.startsWith("Actualización") &&
        email.subject.includes(registeredOrder.id),
    )!;
    assert.equal(registeredStatusEmail.to[0]?.email, "cuenta@example.test");
    assert.match(registeredStatusEmail.textContent, /\/orders\/track\?token=/);
    assert.doesNotMatch(
      registeredStatusEmail.textContent,
      /enlace de seguimiento/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a failed order notification does not fail or roll back the saved order", async () => {
  const { database, orders } = createMemoryDatabase();
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const loggedErrors: unknown[][] = [];
  let notificationAttempts = 0;
  globalThis.fetch = async (input, init) => {
    notificationAttempts += 1;
    assert.equal(String(input), "https://api.brevo.com/v3/smtp/email");
    const email = JSON.parse(String(init?.body)) as {
      to: Array<{ email: string }>;
    };
    assert.equal(email.to[0]?.email, "primaveralbordados@gmail.com");
    assert.equal(
      orders.length,
      1,
      "failed email is attempted after persistence",
    );
    return new Response(null, { status: 503 });
  };
  console.error = (...args: unknown[]) => loggedErrors.push(args);

  try {
    const caller = createCaller(createContext(database));
    const order = await caller.order.createNew({
      items: [{ productId: "c123456789012345678901234", quantity: 1 }],
      address: "Calle 10 # 20-30",
      municipality: "Bogotá",
      department: "Cundinamarca",
      phone: "3105551234",
      email: "cliente@example.test",
      ...testShipping,
    });

    assert.match(order.id, /^c\d{24}$/);
    assert.equal(orders.length, 1);
    assert.equal(notificationAttempts, 2);
    assert.equal(loggedErrors.length, 2);
    assert.match(String(loggedErrors[0]?.[0]), /No se pudo enviar el aviso/);
    assert.doesNotMatch(JSON.stringify(loggedErrors), /cliente@example\.test/);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test("order input does not accept client-selected payment methods", () => {
  const order = {
    ...testShipping,
    items: [{ productId: "c123456789012345678901234", quantity: 1 }],
    address: "Calle 10 # 20-30",
    municipality: "Bogotá",
    department: "Cundinamarca",
  };

  assert.equal(
    createOrderInputSchema.safeParse({
      ...order,
      paymentMethod: "cash",
    }).success,
    false,
  );
  assert.equal(
    createOrderInputSchema.safeParse({
      ...order,
      paymentMethod: "credit-card",
    }).success,
    false,
  );
  assert.equal(createOrderInputSchema.safeParse(order).success, true);
  assert.equal(
    createOrderInputSchema.safeParse({
      ...order,
      shippingRateId: "national-estimate",
      quotedShippingCost: 24000,
    }).success,
    false,
  );
});

test("order creation rejects destinations without a route-specific rate", async () => {
  const { database, orders } = createMemoryDatabase();
  const caller = createCaller(createContext(database));
  await assert.rejects(
    caller.order.createNew({
      items: [{ productId: "c123456789012345678901234", quantity: 1 }],
      address: "Calle 10 # 20-30",
      municipality: "Puerto Carreño",
      department: "Vichada",
      email: "customer@example.test",
      phone: "3105551234",
      ...testShipping,
    }),
    /envío ya no está disponible/i,
  );
  assert.equal(orders.length, 0);
});

test("order creation rejects an unpriced product instead of creating a free order", async () => {
  const { database, orders } = createMemoryDatabase({ productPrice: null });
  const caller = createCaller(createContext(database));

  await assert.rejects(
    caller.order.createNew({
      items: [{ productId: "c123456789012345678901234", quantity: 1 }],
      address: "Calle 10 # 20-30",
      municipality: "Bogotá",
      department: "Cundinamarca",
      email: "customer@example.test",
      phone: "3105551234",
      ...testShipping,
    }),
    /no tiene un precio publicado/i,
  );
  assert.equal(orders.length, 0);
});

test("product names preserve Spanish accents and ñ through API validation", () => {
  const product = productInputSchema.parse({
    name: "  Bolso Rai\u0301z y Niño  ",
    price: 25000,
    productGroup: "NO_BORDADOS",
    embroiderySubgroup: null,
  });

  assert.equal(product.name, "Bolso Raíz y Niño");
  assert.equal(product.name.includes("?"), false);
});

test("product registration accepts a missing price but rejects a zero price", () => {
  const product = {
    name: "Bolso Raíz",
    productGroup: "NO_BORDADOS" as const,
    embroiderySubgroup: null,
  };

  assert.equal(productInputSchema.parse(product).price, null);
  assert.equal(
    productInputSchema.parse({ ...product, price: 25000 }).price,
    25000,
  );
  assert.equal(
    productInputSchema.safeParse({ ...product, price: 0 }).success,
    false,
  );
});

test("product registration never opts into automatic social publication", () => {
  const product = productInputSchema.parse({
    name: "Blusa bordada",
    price: 250000,
    productGroup: "BORDADOS",
    embroiderySubgroup: "BLUSAS",
    autoPublishToFacebook: true,
    autoPublishToInstagram: true,
  });

  assert.equal("autoPublishToFacebook" in product, false);
  assert.equal("autoPublishToInstagram" in product, false);
});

test("a Brevo failure does not leave a usable account verification link", async () => {
  const { database, users, verificationTokens } = createMemoryDatabase();
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const loggedErrors: unknown[][] = [];
  let emailHtml = "";
  let emailToken = "";
  globalThis.fetch = async (_input, init) => {
    emailHtml = (JSON.parse(String(init?.body)) as { htmlContent: string })
      .htmlContent;
    const href = emailHtml.match(/href="([^"]+)"/)?.[1];
    assert.ok(href);
    emailToken = new URL(href).searchParams.get("token") ?? "";
    throw new Error(`Mock provider error for ${emailToken}`);
  };
  console.error = (...args: unknown[]) => loggedErrors.push(args);

  try {
    const caller = createCaller(createContext(database));
    const email = "mail-failure@example.test";
    const result = await caller.user.registerUser({
      email,
      password: "TestPassword1!",
    });

    assert.match(result.message, /recibirás un mensaje/i);
    assert.ok(emailToken);
    assert.equal(result.message.includes(emailToken), false);
    assert.equal(
      emailHtml.replace(/<[^>]*>/g, " ").includes(emailToken),
      false,
      "the token is not displayed in the email body",
    );
    assert.equal(
      JSON.stringify(loggedErrors).includes(emailToken),
      false,
      "provider errors do not expose the token in logs",
    );
    assert.equal(users.get(email)?.emailVerified, null);
    assert.equal(
      verificationTokens.some((item) => item.identifier.endsWith(email)),
      false,
      "an undelivered email's token is removed",
    );
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test("registration succeeds when legacy User address columns are absent", async () => {
  const { database, users } = createMemoryDatabase({
    userAddressColumnsPresent: false,
  });
  const sentEmails: Array<{ to: Array<{ email: string }> }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    sentEmails.push(
      JSON.parse(String(init?.body)) as (typeof sentEmails)[number],
    );
    return new Response(null, { status: 201 });
  };

  try {
    const caller = createCaller(createContext(database));
    const email = "schema-drift@example.test";
    await assert.rejects(
      caller.user.registerUser({
        email: "invalid-email",
        password: "TestPassword1!",
      }),
      (error: unknown) =>
        error instanceof TRPCError &&
        getPublicErrorMessage({
          code: error.code,
          message: error.message,
          cause: error.cause,
        }) === "Revisa los datos ingresados e inténtalo de nuevo.",
    );
    await assert.rejects(
      database.user.findUnique({ where: { email } }),
      (error: unknown) => getSafeErrorMetadata(error).errorCode === "P2022",
    );

    const result = await caller.user.registerUser({
      email,
      password: "TestPassword1!",
    });

    assert.match(result.message, /recibirás un mensaje/i);
    assert.equal(users.get(email)?.emailVerified, null);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0]?.to[0]?.email, email);

    const accountCaller = createCaller(
      createContext(database, users.get(email)!),
    );
    const profile = await accountCaller.user.getProfile();
    assert.equal(profile.addressFieldsAvailable, false);
    assert.equal(profile.municipality, null);
    const updatedProfile = await accountCaller.user.updateProfile({
      name: "Cliente actualizado",
      phone: "3001234567",
      address: "Calle 10 # 20-30",
      municipality: "Bogotá",
      department: "Cundinamarca",
    });
    assert.equal(updatedProfile.addressFieldsAvailable, false);
    assert.equal(updatedProfile.name, "Cliente actualizado");
    assert.equal(users.get(email)?.address, "Calle 10 # 20-30");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Vercel production build migrates before building; preview build does not migrate", async () => {
  const [schema, repair, migration, packageJson] = await Promise.all([
    readFile(new URL("../prisma/schema.prisma", import.meta.url), "utf8"),
    readFile(
      new URL(
        "../prisma/migrations/20261107180000_reconcile_profile_address_columns/migration.sql",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "../prisma/migrations/20261121100000_product_availability_and_gallery/migration.sql",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(schema, /municipality\s+String\?/);
  assert.match(
    repair,
    /ALTER TABLE "User"[\s\S]*ADD COLUMN IF NOT EXISTS "municipality"/,
  );
  assert.match(
    repair,
    /ALTER TABLE "Order"[\s\S]*ADD COLUMN IF NOT EXISTS "municipality"/,
  );
  assert.match(schema, /requiresAvailabilityConfirmation\s+Boolean/);
  assert.match(schema, /images\s+String\[\]/);
  assert.match(
    migration,
    /ADD COLUMN "requiresAvailabilityConfirmation" BOOLEAN NOT NULL DEFAULT false,[\s\S]*ADD COLUMN "images" TEXT\[\] NOT NULL DEFAULT ARRAY\[\]::TEXT\[\]/,
  );
  assert.match(
    packageJson,
    /"vercel-build": "node scripts\/vercel-build\.mjs"/,
  );
  assert.match(packageJson, /"db:migrate": "prisma migrate deploy"/);

  const productionCommands: Array<[string, string[]]> = [];
  runVercelBuild((command, args) => productionCommands.push([command, args]), {
    VERCEL_ENV: "production",
  });
  assert.deepEqual(productionCommands, [
    ["npm", ["run", "db:migrate"]],
    ["npm", ["run", "build"]],
  ]);

  const previewCommands: Array<[string, string[]]> = [];
  runVercelBuild((command, args) => previewCommands.push([command, args]), {
    VERCEL_ENV: "preview",
  });
  assert.deepEqual(previewCommands, [["npm", ["run", "build"]]]);
});

test("public errors are Spanish and internal diagnostics omit raw details", () => {
  const validation = z.string().email().safeParse("not-an-email");
  if (validation.success) {
    throw new Error("the test input must fail email validation");
  }
  assert.equal(
    getPublicErrorMessage({
      code: "BAD_REQUEST",
      message: "Invalid input",
      cause: validation.error,
    }),
    "Revisa los datos ingresados e inténtalo de nuevo.",
  );
  assert.equal(
    getPublicErrorMessage({
      code: "INTERNAL_SERVER_ERROR",
      message: "Invalid prisma.user.findUnique() invocation: SELECT secret",
    }),
    "Ocurrió un problema al procesar la solicitud. Inténtalo de nuevo.",
  );
  assert.equal(
    getPublicErrorMessage({
      code: "UNAUTHORIZED",
      message: "UNAUTHORIZED",
    }),
    "Inicia sesión para continuar.",
  );
  const metadata = getSafeErrorMetadata(
    Object.assign(new Error("SELECT secret FROM User"), {
      code: "P2022",
    }),
  );
  assert.equal(metadata.errorCode, "P2022");
  assert.doesNotMatch(JSON.stringify(metadata), /SELECT|secret|User/);
});
