import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  adminProcedure,
  createTRPCRouter,
  publicProcedure,
} from "@/server/api/trpc";
import { DEFAULT_SHIPPING_SETTINGS } from "@/server/shipping/shipping";
import { quoteShippingWithEnvia } from "@/server/shipping/envia";

const shippingRateFields = z.object({
  destinationMunicipality: z.string().trim().min(2).max(100),
  destinationDepartment: z.string().trim().min(2).max(100),
  packageWeightGrams: z.number().int().min(0).max(10000),
  minWeightGrams: z.number().int().min(1).max(100000),
  maxWeightGrams: z.number().int().min(1).max(100000),
  cost: z.number().int().min(1).max(100000000),
  marginPercent: z.number().int().min(1).max(100).default(20),
  active: z.boolean().default(true),
});

const validatedShippingRateFields = shippingRateFields.refine(
  (rate) => rate.maxWeightGrams >= rate.minWeightGrams,
  {
    path: ["maxWeightGrams"],
    message: "El peso máximo debe ser igual o mayor al mínimo.",
  },
);

const quoteInput = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().cuid(),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1),
  municipality: z.string().trim().min(2).max(100),
  department: z.string().trim().min(2).max(100),
  address: z.string().trim().max(250).optional(),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional()
    .or(z.literal("")),
});

const shippingSettingsInput = z.object({
  defaultGarmentWeightGrams: z.number().int().min(100).max(5000),
  defaultPackageWeightGrams: z.number().int().min(0).max(10000),
  marginPercent: z.number().int().min(1).max(100),
});

export const shippingRouter = createTRPCRouter({
  quote: publicProcedure.input(quoteInput).query(async ({ ctx, input }) => {
    const productIds = [...new Set(input.items.map((item) => item.productId))];
    const [products, rates, settings] = await Promise.all([
      ctx.db.menuItem.findMany({
        where: { id: { in: productIds }, available: true },
        select: { id: true, weightGrams: true, price: true },
      }),
      ctx.db.shippingRate.findMany({ where: { active: true } }),
      ctx.db.shippingSettings.findUnique({ where: { id: "primary" } }),
    ]);
    if (products.length !== productIds.length) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Uno de los productos ya no está disponible.",
      });
    }
    if (
      products.some((product) => product.price === null || product.price <= 0)
    ) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message:
          "Este producto no tiene un precio publicado. Consulta su precio por WhatsApp antes de comprar.",
      });
    }

    const quote = await quoteShippingWithEnvia({
      lines: input.items,
      products,
      rates,
      municipality: input.municipality,
      department: input.department,
      settings: settings ?? DEFAULT_SHIPPING_SETTINGS,
      address: input.address,
      postalCode: input.postalCode,
      declaredValue: input.items.reduce((subtotal, item) => {
        const product = products.find(({ id }) => id === item.productId);
        if (!product?.price || product.price <= 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Uno de los productos no tiene un precio publicado. Consulta su precio por WhatsApp antes de comprar.",
          });
        }
        return subtotal + product.price * item.quantity;
      }, 0),
    });
    if (!quote.available) return quote;
    return {
      available: true as const,
      options: quote.options.map(
        ({
          id,
          shippingCost,
          shippingMarginPercent,
          shippingFixedSurchargeCop,
          provisional,
          provider,
          service,
        }) => ({
          id,
          shippingCost,
          shippingMarginPercent,
          shippingFixedSurchargeCop,
          provisional,
          provider,
          service,
        }),
      ),
    };
  }),

  getSettings: adminProcedure.query(async ({ ctx }) => {
    const settings = await ctx.db.shippingSettings.findUnique({
      where: { id: "primary" },
    });
    return settings ?? { id: "primary", ...DEFAULT_SHIPPING_SETTINGS };
  }),

  updateSettings: adminProcedure
    .input(shippingSettingsInput)
    .mutation(({ ctx, input }) =>
      ctx.db.shippingSettings.upsert({
        where: { id: "primary" },
        create: { id: "primary", ...input },
        update: input,
      }),
    ),

  getRates: adminProcedure.query(({ ctx }) =>
    ctx.db.shippingRate.findMany({
      orderBy: [
        { active: "desc" },
        { destinationDepartment: "asc" },
        { destinationMunicipality: "asc" },
        { minWeightGrams: "asc" },
      ],
    }),
  ),

  createRate: adminProcedure
    .input(validatedShippingRateFields)
    .mutation(({ ctx, input }) => ctx.db.shippingRate.create({ data: input })),

  updateRate: adminProcedure
    .input(
      shippingRateFields
        .extend({ id: z.string().cuid() })
        .refine((rate) => rate.maxWeightGrams >= rate.minWeightGrams, {
          path: ["maxWeightGrams"],
          message: "El peso máximo debe ser igual o mayor al mínimo.",
        }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const existing = await ctx.db.shippingRate.findUnique({ where: { id } });
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "La tarifa de envío ya no existe.",
        });
      }
      return ctx.db.shippingRate.update({ where: { id }, data });
    }),

  deleteRate: adminProcedure
    .input(z.string().cuid())
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db.shippingRate.findUnique({
        where: { id: input },
      });
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "La tarifa de envío ya no existe.",
        });
      }
      await ctx.db.shippingRate.delete({ where: { id: input } });
      return { id: input };
    }),
});
