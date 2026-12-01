import { NextResponse, type NextRequest } from "next/server";

import { releaseExpiredReservations } from "@/lib/orders-reservations";

/**
 * GET /api/cron/expire-reservations — scheduled sweep (vercel.json crons)
 * that releases stock held by unpaid orders whose 15-minute window passed.
 *
 * PRIMARY mechanism is the LAZY expiry sweep in every read path (admin
 * dashboard, orders list, abandoned view, order page, retry endpoint) —
 * real-time and free. This cron is the belt-and-braces cleanup for orders
 * nobody ever looks at again.
 *
 * Schedule note: the Vercel HOBBY plan only permits cron jobs once per day
 * (a more frequent schedule fails the whole deployment), so vercel.json uses
 * a daily 19:30 UTC (01:00 IST) run. On the Pro plan the schedule can be
 * tightened to every 10 minutes for a snappier safety net — the endpoint is
 * idempotent and safe to run at any frequency.
 *
 * Auth: Vercel sends `Authorization: Bearer $CRON_SECRET` when the env var
 * is set. When it is NOT set, the endpoint refuses to run in production (an
 * unauthenticated sweep must not be callable by anyone).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get("authorization");
    const custom = request.headers.get("x-cron-secret");
    if (auth !== `Bearer ${secret}` && custom !== secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production" && process.env.VERCEL) {
    // No secret configured on Vercel — refuse to run as an open endpoint.
    return NextResponse.json({ error: "Cron secret not configured" }, { status: 401 });
  }

  try {
    const results = await releaseExpiredReservations();
    const released = results.filter((r) => r.released).length;
    return NextResponse.json({
      ok: true,
      checked: results.length,
      released,
      at: new Date().toISOString(),
    });
  } catch (e) {
    console.error("[cron] expire-reservations failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: "Sweep failed" }, { status: 500 });
  }
}
