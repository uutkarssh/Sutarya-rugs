/**
 * Cookie names shared between the edge middleware and the server modules.
 * Kept dependency-free so the edge middleware can import it (no node-appwrite,
 * no server-only guard).
 */
export const SESSION_COOKIE = "sr_session";
export const OAUTH_STATE_COOKIE = "sr_oauth_state";
