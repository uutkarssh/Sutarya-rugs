import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { Account, Client } from "node-appwrite";

import { ensureProfile } from "@/lib/auth/profile";
import { isDbConfigured, OAUTH_STATE_COOKIE, requireAppwriteConfig, SESSION_COOKIE, sessionCookieOptions } from "@/lib/appwrite/client";

/**
 * Auth callback (Appwrite OAuth): Google sign-in lands here with
 * `userId`, `secret` and `state` query params. The state is checked against
 * the httpOnly cookie set when the flow started (CSRF protection), the
 * session is created server-side, and our own session cookie is set.
 * Idempotently creates the Profile row on first login.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const userId = searchParams.get("userId");
  const secret = searchParams.get("secret");
  const state = searchParams.get("state");

  if (!isDbConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=auth_not_configured`);
  }
  if (!userId || !secret) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  cookieStore.delete(OAUTH_STATE_COOKIE);

  // The state cookie holds "<random>|<nextPath>"; only accept a sign-in this
  // browser started. Defaults to home when no cookie is present (e.g. an
  // Appwrite-initiated flow without our start action) — but mismatched state
  // values are rejected.
  const [expectedState, nextPath = "/"] = (stateCookie ?? "|/").split("|");
  const next = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
  if (stateCookie && state !== expectedState) {
    return NextResponse.redirect(`${origin}/login?error=state_mismatch`);
  }

  try {
    // createSession needs an API-key context (official Appwrite SSR pattern).
    const { endpoint, projectId, apiKey } = requireAppwriteConfig();
    const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
    const account = new Account(client);
    const session = await account.createSession({ userId, secret });

    cookieStore.set(SESSION_COOKIE, session.secret, sessionCookieOptions());

    const user = await new Account(
      new Client().setEndpoint(endpoint).setProject(projectId).setSession(session.secret),
    ).get();

    // Idempotent profile creation (never touches role).
    await ensureProfile({
      id: user.$id,
      email: user.email ?? "",
      name: user.name ?? null,
    });

    return NextResponse.redirect(`${origin}${next}`);
  } catch (e) {
    // Log only the message, never tokens or full payloads.
    console.error("[auth/callback] failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.redirect(`${origin}/login?error=callback_failed`);
  }
}
