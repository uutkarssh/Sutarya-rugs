import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { middleware } from "@/middleware";
import { SESSION_COOKIE } from "@/lib/appwrite/cookies";

/**
 * Layer 1 of admin protection (spec Section H): the middleware must 404
 * requests to /admin that carry no session cookie. The role check happens
 * in the admin layout (layer 2) and inside every mutating action (layer 3).
 */
describe("middleware admin guard (layer 1)", () => {
  it("returns 404 for anonymous /admin requests", () => {
    const request = new NextRequest("http://localhost:3000/admin");
    const response = middleware(request);
    expect(response.status).toBe(404);
  });

  it("returns 404 for anonymous nested /admin routes", () => {
    const request = new NextRequest("http://localhost:3000/admin/orders/abc");
    const response = middleware(request);
    expect(response.status).toBe(404);
  });

  it("passes through when a session cookie exists (role checked later)", () => {
    const request = new NextRequest("http://localhost:3000/admin");
    request.cookies.set(SESSION_COOKIE, "some-session-secret");
    const response = middleware(request);
    expect(response.status).toBe(200);
  });

  it("does not touch public routes for anonymous users", () => {
    for (const path of ["/", "/collections", "/products/foo", "/login", "/api/track-order"]) {
      const request = new NextRequest(`http://localhost:3000${path}`);
      const response = middleware(request);
      expect(response.status).toBe(200);
    }
  });
});
