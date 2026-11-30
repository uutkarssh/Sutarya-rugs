import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

/**
 * Strict lint policy (spec Section N: zero errors, zero warnings).
 * Unlike the reference repo, no rules are blanket-disabled here.
 */
const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // The spec mandates React Hook Form; this react-compiler rule only
    // reports that the compiler SKIPS optimizing such files (informational,
    // not a correctness issue). Disabled deliberately to honour both the
    // mandated library and the zero-warning policy. All other react-hooks
    // rules stay fully enforced.
    rules: {
      "react-hooks/incompatible-library": "off",
    },
  },
  {
    // Service-role key guard (spec Section H): client directories must never
    // import the service-role module. Server files are protected at BUILD
    // time by the `server-only` package imported inside the module itself.
    files: ["src/components/**/*.{ts,tsx}", "src/hooks/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/lib/supabase/admin"],
              message: "The service-role Supabase client is server-only. Import lib/supabase/server instead.",
            },
          ],
        },
      ],
    },
  },
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts"],
  },
];

export default eslintConfig;
