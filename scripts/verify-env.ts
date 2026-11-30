/**
 * Environment verification (spec Section M — startup check).
 * Prints PASS / WARN / FAIL for every variable. Exits non-zero when a
 * required variable is missing so it can be used as a deploy gate.
 *
 * Run: bun run verify:env
 */

const CHECKS: { name: string; required: boolean; test: (v: string | undefined) => boolean; note: string }[] = [
  { name: "NEXT_PUBLIC_SITE_URL", required: true, test: (v) => Boolean(v && /^https?:\/\//.test(v!)), note: "Public base URL, no trailing slash" },
  { name: "NEXT_PUBLIC_SUPABASE_URL", required: true, test: (v) => Boolean(v && /^https:\/\/.+\.supabase\.co$/.test(v!)), note: "From Supabase → Settings → API" },
  { name: "NEXT_PUBLIC_SUPABASE_ANON_KEY", required: true, test: (v) => Boolean(v && v.length > 100), note: "Public anon key" },
  { name: "SUPABASE_SERVICE_ROLE_KEY", required: true, test: (v) => Boolean(v && v.length > 100), note: "Server-only. NEVER prefix with NEXT_PUBLIC_" },
  { name: "DATABASE_URL", required: true, test: (v) => Boolean(v && v.startsWith("postgres")), note: "Pooled connection (Transaction pooler, port 6543)" },
  { name: "DIRECT_URL", required: true, test: (v) => Boolean(v && v.startsWith("postgres")), note: "Direct connection for migrations (port 5432)" },
  { name: "RAZORPAY_KEY_ID", required: false, test: (v) => Boolean(v && v.startsWith("rzp_")), note: "Required before enabling online payments (Phase 5)" },
  { name: "NEXT_PUBLIC_RAZORPAY_KEY_ID", required: false, test: (v) => Boolean(v && v.startsWith("rzp_")), note: "Same key id, public copy for Checkout" },
  { name: "RAZORPAY_KEY_SECRET", required: false, test: (v) => Boolean(v), note: "Required before enabling online payments (Phase 5)" },
  { name: "RAZORPAY_WEBHOOK_SECRET", required: false, test: (v) => Boolean(v), note: "Required before enabling the webhook (Phase 5)" },
  { name: "ADMIN_EMAIL", required: false, test: (v) => Boolean(v && v.includes("@")), note: "Needed by `bun run create-admin` after first signup" },
  { name: "RESEND_API_KEY", required: false, test: (v) => Boolean(v), note: "Optional — order confirmation emails" },
  { name: "RESEND_FROM_EMAIL", required: false, test: (v) => Boolean(v), note: "Optional — verified sender address" },
  { name: "NEXT_PUBLIC_WHATSAPP_NUMBER", required: false, test: (v) => Boolean(v && /^\d{10,15}$/.test(v!)), note: "Optional fallback; admin setting overrides" },
];

let failed = 0;

console.log("Sutarya Rugs — environment check\n");
for (const check of CHECKS) {
  const value = process.env[check.name];
  const present = Boolean(value);
  const valid = present && check.test(value);
  const status = valid ? "PASS " : present ? "WARN " : check.required ? "FAIL " : "warn ";
  const note = valid ? "" : ` — ${check.note}`;
  console.log(`[${status}] ${check.name}${present ? "" : " (not set)"}${note}`);
  if (!valid && check.required) failed++;
}

if (failed > 0) {
  console.error(`\n${failed} required variable(s) missing or invalid. Fix them before deploying.`);
  process.exit(1);
}
console.log("\nAll required variables present.");
