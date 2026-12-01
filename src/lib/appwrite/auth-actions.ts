"use server";

import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Account, Client, ID, OAuthProvider } from "node-appwrite";

import {
  createAdminClient,
  isDbConfigured,
  OAUTH_STATE_COOKIE,
  requireAppwriteConfig,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/appwrite/client";
import { ensureProfile } from "@/lib/auth/profile";
import { loginSchema, signupSchema, forgotPasswordSchema, resetPasswordSchema } from "@/lib/validation/auth";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";

/**
 * Auth server actions (Appwrite SSR pattern). The client forms call these;
 * every session secret stays server-side in our httpOnly `sr_session` cookie.
 * The browser never talks to Appwrite directly.
 */

export type AuthActionResult =
  | { ok: true }
  | { ok: false; error: string; needsSetup?: boolean };

async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function ip(): Promise<string> {
  return clientIpFromHeaders(await headers());
}

/** Sign in with email + password. Creates our session cookie. */
export async function signInAction(payload: unknown): Promise<AuthActionResult> {
  if (!isDbConfigured()) return { ok: false, error: "Authentication is not configured on this deployment.", needsSetup: true };
  if (!(await rateLimit("login", await ip()))) {
    return { ok: false, error: "Too many attempts. Please wait a minute and try again." };
  }

  const parsed = loginSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Incorrect email or password." };

  try {
    // NOTE: the session secret is only returned when the session is created
    // with an API-key context (Appwrite hides it for plain guest clients) —
    // the official Appwrite SSR pattern uses the admin client here.
    const { account } = createAdminClient();
    const session = await account.createEmailPasswordSession(parsed.data);

    // Store the session secret in our httpOnly cookie.
    const store = await cookies();
    store.set(SESSION_COOKIE, session.secret, sessionCookieOptions());

    // Idempotent profile row (never touches role).
    await ensureProfile({ id: session.userId, email: parsed.data.email });
    return { ok: true };
  } catch {
    // Never reveal whether the email exists (spec Section H).
    return { ok: false, error: "Incorrect email or password." };
  }
}

/** Create an account, sign in immediately, create the profile row. */
export async function signUpAction(payload: unknown): Promise<AuthActionResult> {
  if (!isDbConfigured()) return { ok: false, error: "Authentication is not configured on this deployment.", needsSetup: true };
  if (!(await rateLimit("signup", await ip()))) {
    return { ok: false, error: "Too many attempts. Please wait a minute and try again." };
  }

  const parsed = signupSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  }

  try {
    // Admin client (API key): account.create + session creation whose secret
    // is returned only in an API-key context (official Appwrite SSR pattern).
    const { account } = createAdminClient();
    const user = await account.create(ID.unique(), parsed.data.email, parsed.data.password, parsed.data.name);

    const session = await account.createEmailPasswordSession({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    const store = await cookies();
    store.set(SESSION_COOKIE, session.secret, sessionCookieOptions());

    await ensureProfile({ id: user.$id, email: parsed.data.email, name: parsed.data.name });

    // Send the verification email (best-effort, non-blocking; login is not
    // blocked on it — Appwrite's default allows unverified sign-in).
    void (async () => {
      try {
        const { endpoint, projectId } = requireAppwriteConfig();
        const client = new Client().setEndpoint(endpoint).setProject(projectId).setSession(session.secret);
        await new Account(client).createEmailVerification({ url: `${await origin()}/auth/verify` });
      } catch {
        /* verification email is best-effort */
      }
    })();

    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (message.includes("already registered") || message.includes("user_already_exists")) {
      return { ok: false, error: "An account with this email already exists. Try signing in instead." };
    }
    if (message.toLowerCase().includes("password")) {
      return { ok: false, error: "Please choose a stronger password (at least 8 characters)." };
    }
    return { ok: false, error: "Could not create your account. Please try again." };
  }
}

/**
 * Start Google sign-in. Returns the provider authorization URL after setting
 * a random `state` cookie (CSRF protection, verified in the callback).
 * The client redirects the browser to the returned URL.
 */
export async function startGoogleSignInAction(
  nextPath: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!isDbConfigured()) return { ok: false, error: "Authentication is not configured on this deployment." };

  try {
    const { account } = createAdminClient();
    const state = randomBytes(32).toString("hex");
    const store = await cookies();
    const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
    store.set(OAUTH_STATE_COOKIE, `${state}|${safeNext}`, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });

    const url = await account.createOAuth2Token({
      provider: OAuthProvider.Google,
      success: `${await origin()}/auth/callback`,
      failure: `${await origin()}/login?error=oauth_failed`,
      state,
      scopes: ["openid", "email", "profile"],
    });
    return { ok: true, url };
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (message.includes("provider") || message.includes("not configured") || message.includes("invalid_provider")) {
      return { ok: false, error: "Google sign-in is not enabled for this Appwrite project. Enable it in Appwrite Console → Auth → Providers." };
    }
    return { ok: false, error: "Could not start Google sign-in. Please try again." };
  }
}

/** Sign out: delete the Appwrite session server-side and clear our cookie. */
export async function signOutAction(): Promise<void> {
  const store = await cookies();
  const secret = store.get(SESSION_COOKIE)?.value;
  store.delete(SESSION_COOKIE);
  if (!secret || !isDbConfigured()) return;
  try {
    const { endpoint, projectId } = requireAppwriteConfig();
    const client = new Client().setEndpoint(endpoint).setProject(projectId).setSession(secret);
    await new Account(client).deleteSession("current");
  } catch {
    /* session already gone — cookie cleared either way */
  }
}

/** Sign out and go home — usable directly as a <form action={...}>. */
export async function signOutAndRedirect(): Promise<void> {
  await signOutAction();
  redirect("/");
}

/** Send the password-reset email (never reveals whether the email exists). */
export async function requestPasswordResetAction(payload: unknown): Promise<AuthActionResult> {
  if (!isDbConfigured()) return { ok: false, error: "Authentication is not configured on this deployment.", needsSetup: true };
  if (!(await rateLimit("passwordReset", await ip()))) {
    return { ok: false, error: "Too many attempts. Please wait a minute and try again." };
  }

  const parsed = forgotPasswordSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Enter a valid email address." };

  try {
    const { account } = createAdminClient();
    // The email link lands on /reset-password (the page that reads the
    // userId+secret query params Appwrite appends to this URL).
    await account.createRecovery(parsed.data.email, `${await origin()}/reset-password`);
  } catch {
    /* Swallow everything — the response is identical whether or not the
       account exists (no account enumeration). */
  }
  return { ok: true };
}

const completeResetSchema = resetPasswordSchema.extend({
  userId: z.string().min(1),
  secret: z.string().min(1),
});

/**
 * Complete the password reset from the email link (userId + secret arrive as
 * query params on /reset-password; the form posts them back with the new
 * password).
 */
export async function completePasswordResetAction(payload: unknown): Promise<AuthActionResult> {
  if (!isDbConfigured()) return { ok: false, error: "Authentication is not configured on this deployment.", needsSetup: true };

  const parsed = completeResetSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Please enter a valid new password." };

  try {
    const { account } = createAdminClient();
    await account.updateRecovery({
      userId: parsed.data.userId,
      secret: parsed.data.secret,
      password: parsed.data.password,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "This reset link is invalid or has expired. Request a new one." };
  }
}
