/**
 * Environment verification (spec Section M — startup check).
 * Prints PASS / WARN / FAIL for every variable. Exits non-zero when a
 * required variable is missing so it can be used as a deploy gate.
 *
 * Run: bun run verify:env
 */

const CHECKS: { name: string; required: boolean; test: (v: string | undefined) => boolean; note: string }[] = [
  { name: "NEXT_PUBLIC_SITE_URL", required: true, test: (v) => Boolean(v && /^https?:\/\//.test(v!)), note: "Public base URL, no trailing slash" },
  { name: "APPWRITE_ENDPOINT", required: true, test: (v) => Boolean(v && /^https:\/\/.+\/v1$/.test(v!)), note: "e.g. https://sgp.cloud.appwrite.io/v1" },
  { name: "APPWRITE_PROJECT_ID", required: true, test: (v) => Boolean(v && /^[a-f0-9]{20,32}$/.test(v!)), note: "Project id from Appwrite → Overview (20–32 hex chars)" },
  { name: "APPWRITE_API_KEY", required: true, test: (v) => Boolean(v && v.startsWith("standard_") && v.length > 100), note: "Standard API key with tables+users+storage scopes. NEVER prefix with NEXT_PUBLIC_" },
  { name: "FAMGATEWAY_API_KEY", required: false, test: (v) => Boolean(v && v.startsWith("fam_")), note: "Required before enabling online UPI payments (famgateway.in → API Keys)" },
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
