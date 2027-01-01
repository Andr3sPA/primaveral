import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  createTRPCRouter,
  adminProcedure,
  publicProcedure,
} from "@/server/api/trpc";
import {
  FulfillmentType,
  EmbroiderySubgroup,
  ProductGroup,
} from "@prisma/client";

const productInputFields = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .transform((name) => name.normalize("NFC")),
  description: z.string().trim().max(500).optional(),
  currency: z.string().length(1).default("$"),
  price: z
    .number()
    .finite()
    .positive("El precio debe ser mayor a cero")
    .nullable()
    .default(null),
  image: z.string().url().nullable().optional(),
  images: z.array(z.string().url()).max(8).default([]),
  productGroup: z.nativeEnum(ProductGroup),
  embroiderySubgroup: z.nativeEnum(EmbroiderySubgroup).nullable(),
  sizes: z.array(z.string().trim().min(1)).max(12).default([]),
  colors: z.array(z.string().trim().min(1)).max(12).default([]),
  stock: z.number().int().min(0).max(100000).default(0),
  weightGrams: z.number().int().min(0).max(100000).default(0),
  featured: z.boolean().default(false),
  fulfillmentType: z.nativeEnum(FulfillmentType).default("READY_TO_SHIP"),
  leadTimeDays: z.number().int().min(0).max(365).default(0),
  requiresAvailabilityConfirmation: z.boolean().default(false),
});

function validateProductGroup(
  product: Pick<
    z.infer<typeof productInputFields>,
    "productGroup" | "embroiderySubgroup"
  >,
  context: z.RefinementCtx,
) {
  if (
    (product.productGroup === ProductGroup.BORDADOS) !==
    (product.embroiderySubgroup !== null)
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["embroiderySubgroup"],
      message:
        product.productGroup === ProductGroup.BORDADOS
          ? "Selecciona un subgrupo para los productos bordados"
          : "Los productos no bordados no tienen subgrupo",
    });
  }
}

export const productInputSchema =
  productInputFields.superRefine(validateProductGroup);

export const menuRouter = createTRPCRouter({
  registerMenuItem: adminProcedure
    .input(productInputSchema)
    .mutation(({ ctx, input }) => ctx.db.menuItem.create({ data: input })),

  updateMenuItem: adminProcedure
    .input(
      productInputFields
        .extend({ id: z.string().cuid() })
        .superRefine(validateProductGroup),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const existing = await ctx.db.menuItem.findUnique({ where: { id } });
      if (!existing)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Producto no encontrado",
        });
      return ctx.db.menuItem.update({ where: { id }, data });
    }),
  toggleAvailability: adminProcedure
    .input(z.object({ id: z.string().cuid(), available: z.boolean() }))
    .mutation(({ ctx, input }) =>
      ctx.db.menuItem.update({
        where: { id: input.id },
        data: { available: input.available },
      }),
    ),

  updateStock: adminProcedure
    .input(
      z.object({
        id: z.string().cuid(),
        stock: z.number().int().min(0).max(100000),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.menuItem.update({
        where: { id: input.id },
        data: { stock: input.stock },
      }),
    ),

  deleteMenuItem: adminProcedure
    .input(z.string().cuid())
    .mutation(async ({ ctx, input }) => {
      const orderItemCount = await ctx.db.orderItem.count({
        where: { menuItemId: input },
      });

      if (orderItemCount > 0) {
        await ctx.db.menuItem.update({
          where: { id: input },
          data: { available: false },
        });
        return { status: "archived" as const };
      }

      try {
        await ctx.db.menuItem.delete({ where: { id: input } });
        return { status: "deleted" as const };
      } catch (error) {
        const orderItemsAfterDeleteFailure = await ctx.db.orderItem.count({
          where: { menuItemId: input },
        });
        if (orderItemsAfterDeleteFailure === 0) throw error;

        await ctx.db.menuItem.update({
          where: { id: input },
          data: { available: false },
        });
        return { status: "archived" as const };
      }
    }),

  getMenuItems: adminProcedure.query(({ ctx }) =>
    ctx.db.menuItem.findMany({ orderBy: { createdAt: "desc" } }),
  ),

  getPublicMenuItems: publicProcedure.query(({ ctx }) =>
    ctx.db.menuItem.findMany({
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    }),
  ),

  getMenuItemDetails: publicProcedure
    .input(z.string().cuid())
    .query(({ ctx, input }) =>
      ctx.db.menuItem.findUnique({ where: { id: input } }),
    ),
});
