/**
 * Promotes a Profile to ADMIN (spec Section H).
 *
 * The role is changed ONLY by the owner through this script (or directly in
 * the database). Users can never change their own role.
 *
 * Prerequisites:
 *   1. The person has signed up at /signup with the email in ADMIN_EMAIL
 *      (a Profile row must already exist — the profile is keyed by the
 *      Supabase auth user id, which only exists after signup).
 *   2. ADMIN_EMAIL is set in the environment (.env or deployment vars).
 *
 * Run: bun run create-admin
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) {
    console.error("ADMIN_EMAIL is not set. Add it to your environment (see .env.example) and try again.");
    process.exit(1);
  }

  const profile = await db.profile.findUnique({ where: { email } });

  if (!profile) {
    console.error(`No Profile found for ${email}.`);
    console.error("Ask the owner to sign up at /signup with this email first, then re-run this script.");
    process.exit(1);
  }

  if (profile.role === "ADMIN") {
    console.log(`${email} is already an ADMIN. Nothing to do.`);
    return;
  }

  await db.profile.update({ where: { id: profile.id }, data: { role: "ADMIN" } });
  await db.auditLog.create({
    data: {
      actorProfileId: profile.id,
      action: "profile.promote_admin",
      entityType: "Profile",
      entityId: profile.id,
      diff: { role: { from: "CUSTOMER", to: "ADMIN" } },
    },
  });

  console.log(`Done. ${email} is now an ADMIN.`);
  console.log("They can sign in at /login and manage the store at /admin.");
}

main()
  .catch((e) => {
    console.error("create-admin failed:", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
