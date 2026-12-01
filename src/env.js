import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  /**
   * Specify your server-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars.
   */
  server: {
    AUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? z.string()
        : z.string().optional(),
    OAUTH_CLIENT_ID: z.string().min(1).optional(),
    OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
    DATABASE_URL: z.string().url(),
    DIRECT_URL: z.string().url().optional(),
    CLOUDINARY_URL: z.string().url().optional(),
    CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
    CLOUDINARY_API_KEY: z.string().min(1).optional(),
    CLOUDINARY_API_SECRET: z.string().min(1).optional(),
    API_KEY_BREVO: z.string().min(1).optional(),
    BREVO_API_KEY: z.string().min(1).optional(),
    BREVO_SENDER_EMAIL: z.string().email().optional(),
    BREVO_SENDER_NAME: z.string().min(1).optional(),
    APP_URL: z.string().url().optional(),
    AUTH_URL: z.string().url().optional(),
    CRON_SECRET: z.string().min(32).optional(),
    META_PAGE_ID: z.string().min(1).optional(),
    META_INSTAGRAM_USER_ID: z.string().min(1).optional(),
    META_PAGE_ACCESS_TOKEN: z.string().min(1).optional(),
    META_APP_ID: z.string().min(1).optional(),
    META_APP_SECRET: z.string().min(1).optional(),
    META_USER_TOKEN: z.string().min(1).optional(),
    META_APP_TOKEN: z.string().min(1).optional(),
    META_ACCESS_TOKEN: z.string().min(1).optional(),
    META_GRAPH_API_VERSION: z
      .string()
      .regex(/^v\d+\.\d+$/)
      .default("v27.0"),
    WOMPI_LLAVE_PUBLICA: z.string().min(1).optional(),
    WOMPI_LLAVE_PRIVADA: z.string().min(1).optional(),
    WOMPI_EVENTOS: z.string().min(1).optional(),
    WOMPI_INTEGRIDAD: z.string().min(1).optional(),
    WOMPI_REDIRECT_URL: z.string().url().optional(),
    WOMPI_LIVE_PAYMENTS_ENABLED: z.enum(["true", "false"]).optional(),
    ENVIA_TOKEN: z.string().min(1).optional(),
    ENVIA_QUOTES_ENABLED: z.enum(["true", "false"]).optional(),
    ENVIA_ORIGIN_STREET: z.string().min(4).optional(),
    ENVIA_ORIGIN_POSTAL_CODE: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
    ENVIA_ORIGIN_PHONE: z.string().min(7).optional(),
    ENVIA_PRICE_UPLIFT_PERCENT: z.coerce
      .number()
      .int()
      .min(30)
      .max(40)
      .default(35),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
  },

  /**
   * Specify your client-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars. To expose them to the client, prefix them with
   * `NEXT_PUBLIC_`.
   */
  client: {
    // NEXT_PUBLIC_CLIENTVAR: z.string(),
  },

  /**
   * You can't destruct `process.env` as a regular object in the Next.js edge runtimes (e.g.
   * middlewares) or client-side so we need to destruct manually.
   */
  runtimeEnv: {
    DIRECT_URL: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    OAUTH_CLIENT_ID: process.env.OAUTH_CLIENT_ID,
    OAUTH_CLIENT_SECRET: process.env.OAUTH_CLIENT_SECRET,
    DATABASE_URL: process.env.DATABASE_URL,
    CLOUDINARY_URL: process.env.CLOUDINARY_URL,
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
    API_KEY_BREVO: process.env.API_KEY_BREVO,
    BREVO_API_KEY: process.env.BREVO_API_KEY,
    BREVO_SENDER_EMAIL: process.env.BREVO_SENDER_EMAIL,
    BREVO_SENDER_NAME: process.env.BREVO_SENDER_NAME,
    APP_URL: process.env.APP_URL,
    AUTH_URL: process.env.AUTH_URL,
    CRON_SECRET: process.env.CRON_SECRET,
    META_PAGE_ID: process.env.META_PAGE_ID,
    META_INSTAGRAM_USER_ID: process.env.META_INSTAGRAM_USER_ID,
    // Prefer the explicit Page token; accept META_ACCESS_TOKEN as alias.
    // Use || so empty strings also fall through before emptyStringAsUndefined.
    META_PAGE_ACCESS_TOKEN:
      process.env.META_PAGE_ACCESS_TOKEN || process.env.META_ACCESS_TOKEN,
    META_APP_ID: process.env.META_APP_ID,
    META_APP_SECRET: process.env.META_APP_SECRET,
    META_USER_TOKEN: process.env.META_USER_TOKEN,
    META_APP_TOKEN: process.env.META_APP_TOKEN,
    META_ACCESS_TOKEN: process.env.META_ACCESS_TOKEN,
    META_GRAPH_API_VERSION: process.env.META_GRAPH_API_VERSION,
    WOMPI_LLAVE_PUBLICA: process.env.WOMPI_LLAVE_PUBLICA,
    WOMPI_LLAVE_PRIVADA: process.env.WOMPI_LLAVE_PRIVADA,
    WOMPI_EVENTOS: process.env.WOMPI_EVENTOS,
    WOMPI_INTEGRIDAD: process.env.WOMPI_INTEGRIDAD,
    WOMPI_REDIRECT_URL: process.env.WOMPI_REDIRECT_URL,
    WOMPI_LIVE_PAYMENTS_ENABLED: process.env.WOMPI_LIVE_PAYMENTS_ENABLED,
    ENVIA_TOKEN: process.env.ENVIA_TOKEN,
    ENVIA_QUOTES_ENABLED: process.env.ENVIA_QUOTES_ENABLED,
    ENVIA_ORIGIN_STREET: process.env.ENVIA_ORIGIN_STREET,
    ENVIA_ORIGIN_POSTAL_CODE: process.env.ENVIA_ORIGIN_POSTAL_CODE,
    ENVIA_ORIGIN_PHONE: process.env.ENVIA_ORIGIN_PHONE,
    ENVIA_PRICE_UPLIFT_PERCENT: process.env.ENVIA_PRICE_UPLIFT_PERCENT,
    NODE_ENV: process.env.NODE_ENV,
  },
  /**
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially
   * useful for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  /**
   * Makes it so that empty strings are treated as undefined. `SOME_VAR: z.string()` and
   * `SOME_VAR=''` will throw an error.
   */
  emptyStringAsUndefined: true,
});
