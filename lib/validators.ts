import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const pinSwitchSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, "PIN must be 4 digits"),
});

export const matrixSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  brand: z.string().min(1),
  styleCode: z
    .string()
    .regex(/^[A-Z0-9]{2,8}$/, "Style code must be 2-8 uppercase letters/digits"),
  hsnCode: z.string().min(2),
  baseMrp: z.number().positive(),
  basePrice: z.number().positive(),
  taxRateOverride: z.number().min(0).max(28).nullable().optional(),
  sizes: z.array(z.string().min(1)).min(1),
  colors: z.array(z.string().min(1)).min(1),
  stockPerVariant: z.number().int().min(0).default(0),
});

export const paymentSchema = z.object({
  method: z.enum(["CASH", "UPI", "CARD", "STORE_CREDIT"]),
  amount: z.number().positive(),
  referenceId: z.string().optional(),
});

export const createOrderSchema = z.object({
  localRefId: z.string().uuid().optional(),
  customerId: z.string().optional(),
  phone: z
    .string()
    .regex(/^\d{10}$/)
    .optional(),
  items: z
    .array(
      z.object({
        variantId: z.string(),
        quantity: z.number().int().positive(),
        discount: z.number().min(0).default(0),
      }),
    )
    .min(1),
  cartDiscount: z.number().min(0).default(0),
  payments: z.array(paymentSchema).min(1),
  note: z.string().max(500).optional(),
  hold: z.boolean().default(false),
});

export const exchangeSchema = z
  .object({
    returns: z
      .array(
        z.object({
          itemId: z.string(),
          quantity: z.number().int().positive(),
        }),
      )
      .default([]),
    swaps: z
      .array(
        z.object({
          itemId: z.string(),
          quantity: z.number().int().positive(),
          toVariantId: z.string(),
        }),
      )
      .default([]),
    extraPayments: z.array(paymentSchema).default([]),
    note: z.string().max(500).optional(),
  })
  .refine((v) => v.returns.length + v.swaps.length > 0, {
    message: "Pick at least one item to return or swap",
  });

export const openShiftSchema = z.object({
  openingCash: z.number().min(0),
});

export const closeShiftSchema = z.object({
  actualCash: z.number().min(0),
});

export const customerSchema = z.object({
  phone: z.string().regex(/^\d{10}$/, "Phone must be a 10-digit mobile number"),
  name: z.string().max(100).optional(),
});

export const settingsSchema = z.object({
  storeName: z.string().min(1),
  gstin: z.string(),
  address: z.string(),
  phone: z.string(),
  upiId: z.string(),
  returnWindowDays: z.number().int().min(0),
  managerDiscountCap: z.number().min(0).max(100),
  deadStockDays: z.number().int().min(1),
  apparelGstThreshold: z.number().min(0),
  gstLowRate: z.number().min(0).max(28),
  gstHighRate: z.number().min(0).max(28),
  receiptFooter: z.string(),
});

export const ADJUST_REASONS = ["RESTOCK", "DAMAGED", "THEFT", "AUDIT_ADJUSTMENT", "RETURN"] as const;

export const adjustSchema = z
  .object({
    variantId: z.string().min(1),
    action: z.enum(["ADD", "REMOVE", "SET"]),
    quantity: z.number().int().positive(),
    reason: z.enum(ADJUST_REASONS),
    note: z.string().max(500).optional(),
    // Audit override: only relevant when REMOVE would push stock below zero.
    allowNegative: z.boolean().default(false),
  });

export const pricePatchSchema = z
  .object({
    mrp: z.number().positive().optional(),
    sellingPrice: z.number().positive().optional(),
    applyToAllSizes: z.boolean().default(false),
  })
  .refine((v) => v.mrp !== undefined || v.sellingPrice !== undefined, {
    message: "Provide at least one of mrp / sellingPrice",
  })
  .refine((v) => v.mrp === undefined || v.sellingPrice === undefined || v.sellingPrice <= v.mrp, {
    message: "Selling price cannot exceed MRP",
  });

export const promotionSchema = z
  .object({
    name: z.string().min(1).max(120),
    type: z.enum(["PERCENTAGE", "FLAT_AMOUNT"]),
    value: z.number().positive(),
    category: z.string().min(1).nullable(),
    startDate: z.string().datetime().or(z.string().min(4)),
    endDate: z.string().datetime().or(z.string().min(4)),
    isActive: z.boolean().default(true),
  })
  .refine((v) => new Date(v.startDate) < new Date(v.endDate), {
    message: "Promotion must start before it ends",
  });

export const promotionPatchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  type: z.enum(["PERCENTAGE", "FLAT_AMOUNT"]).optional(),
  value: z.number().positive().optional(),
  category: z.string().min(1).nullable().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  isActive: z.boolean().optional(),
});

