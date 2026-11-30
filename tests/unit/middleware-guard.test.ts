import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/middleware";

/**
 * Layer 1 of admin protection (spec Section H): middleware must 404
 * anonymous requests to /admin when Supabase is configured, and pass
 * through when it is not (the layout guard in layer 2 then fails closed).
 */
describe("middleware admin guard (layer 1)", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
  });

  it("passes through when Supabase is not configured (fail-safe)", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const request = new NextRequest("http://localhost:3000/admin");
    const response = await updateSession(request);
    expect(response.status).toBe(200);
  });

  it("returns 404 for anonymous /admin requests when Supabase is configured", async () => {
    // Point at an unreachable Supabase URL: getUser() fails => no user =>
    // the guard must treat the request as anonymous (fail closed).
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unreachable-test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "a".repeat(200);

    const request = new NextRequest("http://localhost:3000/admin");
    const response = await updateSession(request);
    expect(response.status).toBe(404);
  });

  it("does not touch public routes for anonymous users", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unreachable-test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "a".repeat(200);

    const request = new NextRequest("http://localhost:3000/collections/kilim-rugs");
    const response = await updateSession(request);
    expect(response.status).toBe(200);
  });
});
