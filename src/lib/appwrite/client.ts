import "server-only";

import { Account, Client, Storage, TablesDB } from "node-appwrite";
import { cookies } from "next/headers";

import { SESSION_COOKIE, OAUTH_STATE_COOKIE } from "@/lib/appwrite/cookies";
import { requireAppwriteConfig } from "@/lib/appwrite/config";

export { SESSION_COOKIE, OAUTH_STATE_COOKIE };
export {
  getAppwriteConfig,
  requireAppwriteConfig,
  databaseId,
  isBuildPhase,
  isDbConfigured,
  withData,
} from "@/lib/appwrite/config";

/**
 * Appwrite server clients (Supabase replacement).
 *
 * Environment (server-only, never NEXT_PUBLIC_ — every Appwrite call in this
 * app runs on the server; the browser only ever talks to this Next.js app):
 *   APPWRITE_ENDPOINT     e.g. https://sgp.cloud.appwrite.io/v1
 *   APPWRITE_PROJECT_ID   32-char project id
 *   APPWRITE_API_KEY      standard API key (scopes: tables, users, storage)
 *   APPWRITE_DATABASE_ID  optional, defaults to "sutarya"
 *
 * Session cookie: our own httpOnly cookie `sr_session` holds the Appwrite
 * session secret (official Appwrite SSR pattern — see docs/PHASE-9.md).
 */

/** Admin client: endpoint + project + API key. Bypasses all row permissions. */
export function createAdminClient() {
  const { endpoint, projectId, apiKey } = requireAppwriteConfig();
  const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
  return {
    client,
    get account() {
      return new Account(client);
    },
    get tables() {
      return new TablesDB(client);
    },
    get storage() {
      return new Storage(client);
    },
  };
}

/**
 * Anonymous client: endpoint + project, no key, no session. Used for
 * signup/login/password-recovery — endpoints that create a user session and
 * return its secret (which we then store in our httpOnly cookie).
 */
export function createAnonymousClient() {
  const { endpoint, projectId } = requireAppwriteConfig();
  const client = new Client().setEndpoint(endpoint).setProject(projectId);
  return {
    client,
    get account() {
      return new Account(client);
    },
  };
}

/**
 * Session client: endpoint + project + the session secret from our cookie.
 * Returns null when there is no session cookie (callers treat that as
 * "not signed in" — fail-closed, never fail-open).
 */
export async function createSessionClient() {
  const { endpoint, projectId } = requireAppwriteConfig();
  const secret = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!secret) return null;
  const client = new Client().setEndpoint(endpoint).setProject(projectId).setSession(secret);
  return {
    client,
    get account() {
      return new Account(client);
    },
    get tables() {
      return new TablesDB(client);
    },
  };
}

/** Cookie options for the session cookie (httpOnly, lax, 1 year — matches Appwrite session lifetime). */
export function sessionCookieOptions(maxAgeSeconds = 60 * 60 * 24 * 365) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
