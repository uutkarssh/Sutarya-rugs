import type { Metadata } from "next";

import { db } from "@/lib/db";
import { CouponManager } from "@/components/admin/coupon-manager";

export const metadata: Metadata = { title: "Coupons" };

export default async function AdminCouponsPage() {
  const coupons = await db.coupon.findMany({ orderBy: { createdAt: "desc" } });
  return <CouponManager coupons={coupons} />;
}
