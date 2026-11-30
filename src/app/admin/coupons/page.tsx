import type { Metadata } from "next";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapCoupon } from "@/lib/appwrite/models";
import { CouponManager } from "@/components/admin/coupon-manager";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Coupons" };

export default async function AdminCouponsPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const coupons = (await listRows(T.coupons, [Query.orderDesc("$createdAt")])).map(mapCoupon);
  return <CouponManager coupons={coupons} />;
}
