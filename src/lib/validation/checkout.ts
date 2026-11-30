import { z } from "zod";

import { addressSchema, indianPhoneSchema } from "@/lib/validation/auth";

/** Checkout input validation (spec Section L — both sides, strict). */

export const checkoutLineSchema = z.object({
  sku: z.string().trim().min(3).max(40),
  quantity: z.number().int().min(1).max(50),
});

export const checkoutSchema = z
  .object({
    lines: z.array(checkoutLineSchema).min(1, "Your bag is empty").max(50),
    email: z.string().trim().toLowerCase().email(),
    phone: indianPhoneSchema,
    address: addressSchema.omit({ isDefault: true }),
    couponCode: z.string().trim().max(40).optional().or(z.literal("")),
    paymentMethod: z.enum(["UPI", "COD"]),
    notes: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .strict();

export type CheckoutInput = z.infer<typeof checkoutSchema>;

/**
 * UPI verification: the client only ever sends identifiers — the amount and
 * the paid status come from FamGateway server-to-server, never the client.
 */
export const verifyPaymentSchema = z
  .object({
    orderNumber: z.string().trim().regex(/^SR-\d{4}-\d{6}$/, "Invalid order number"),
    famOrderId: z.string().trim().regex(/^fg_[A-Za-z0-9]{4,32}$/, "Invalid payment session"),
  })
  .strict();

export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;

/** Retry: create a fresh FamGateway session for an unpaid UPI order. */
export const retryPaymentSchema = z
  .object({
    orderNumber: z.string().trim().regex(/^SR-\d{4}-\d{6}$/, "Invalid order number"),
  })
  .strict();

export type RetryPaymentInput = z.infer<typeof retryPaymentSchema>;

export const cartEstimateSchema = z
  .object({
    lines: z.array(checkoutLineSchema).min(1).max(50),
    pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit pincode"),
    couponCode: z.string().trim().max(40).optional().or(z.literal("")),
  })
  .strict();

export type CartEstimateInput = z.infer<typeof cartEstimateSchema>;
