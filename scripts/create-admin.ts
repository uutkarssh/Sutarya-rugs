/**
 * Promotes a Profile to ADMIN (spec Section H).
 *
 * The role is changed ONLY by the owner through this script (or directly in
 * the Appwrite console). Users can never change their own role.
 *
 * Prerequisites:
 *   1. The person has signed up at /signup with the email in ADMIN_EMAIL
 *      (a Profile row must already exist — the profile is keyed by the
 *      Appwrite auth user id, which only exists after signup).
 *   2. ADMIN_EMAIL is set in the environment (.env or deployment vars).
 *
 * Run: bun run create-admin
 */

import { Client, TablesDB, Query } from "node-appwrite";

const ENDPOINT = process.env.APPWRITE_ENDPOINT;
const PROJECT = process.env.APPWRITE_PROJECT_ID;
const KEY = process.env.APPWRITE_API_KEY;
const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "sutarya";

if (!ENDPOINT || !PROJECT || !KEY) {
  console.error("Missing APPWRITE_ENDPOINT / APPWRITE_PROJECT_ID / APPWRITE_API_KEY. See .env.example.");
  process.exit(1);
}

const client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(KEY);
const tables = new TablesDB(client);

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) {
    console.error("ADMIN_EMAIL is not set. Add it to your environment (see .env.example) and try again.");
    process.exit(1);
  }

  const res = await tables.listRows({
    databaseId: DATABASE_ID,
    tableId: "profiles",
    queries: [Query.equal("email", email), Query.limit(1)],
  });
  const profile = res.rows[0];

  if (!profile) {
    console.error(`No Profile found for ${email}.`);
    console.error("Ask the owner to sign up at /signup with this email first, then re-run this script.");
    process.exit(1);
  }

  if (profile.role === "ADMIN") {
    console.log(`${email} is already an ADMIN. Nothing to do.`);
    return;
  }

  await tables.updateRow({
    databaseId: DATABASE_ID,
    tableId: "profiles",
    rowId: profile.$id,
    data: { role: "ADMIN" },
  });
  await tables.createRow({
    databaseId: DATABASE_ID,
    tableId: "audit_logs",
    rowId: crypto.randomUUID().replace(/-/g, ""),
    data: {
      actorProfileId: profile.$id,
      action: "profile.promote_admin",
      entityType: "Profile",
      entityId: profile.$id,
      diff: JSON.stringify({ role: { from: "CUSTOMER", to: "ADMIN" } }),
    },
  });

  console.log(`Done. ${email} is now an ADMIN.`);
  console.log("They can sign in at /login and manage the store at /admin.");
}

main().catch((e) => {
  console.error("create-admin failed:", e);
  process.exit(1);
});
