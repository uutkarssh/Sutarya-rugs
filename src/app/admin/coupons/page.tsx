import type { Metadata } from "next";

import { db } from "@/lib/db";
import { CouponManager } from "@/components/admin/coupon-manager";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Coupons" };

export default async function AdminCouponsPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const coupons = await db.coupon.findMany({ orderBy: { createdAt: "desc" } });
  return <CouponManager coupons={coupons} />;
}
