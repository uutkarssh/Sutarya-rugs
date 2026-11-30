import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { Account, Client } from "node-appwrite";

import { SESSION_COOKIE, requireAppwriteConfig } from "@/lib/appwrite/client";

/**
 * Email-verification callback: the verification email links here with
 * `userId` and `secret`; this route confirms them against the SIGNED-IN
 * user's session (Appwrite requires the session to match the user).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const userId = searchParams.get("userId");
  const secret = searchParams.get("secret");

  const cookieStore = await cookies();
  const sessionSecret = cookieStore.get(SESSION_COOKIE)?.value;
  if (!userId || !secret || !sessionSecret) {
    return NextResponse.redirect(`${origin}/account?verified=0`);
  }

  try {
    const { endpoint, projectId } = requireAppwriteConfig();
    const client = new Client().setEndpoint(endpoint).setProject(projectId).setSession(sessionSecret);
    await new Account(client).updateEmailVerification({ userId, secret });
    return NextResponse.redirect(`${origin}/account?verified=1`);
  } catch (e) {
    console.error("[auth/verify] failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.redirect(`${origin}/account?verified=0`);
  }
}
