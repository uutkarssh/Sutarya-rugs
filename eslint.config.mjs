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
    // API-key guard (spec Section H): client directories must never import
    // the server-only Appwrite modules. Server files are protected at BUILD
    // time by the `server-only` package imported inside the modules themselves.
    files: ["src/components/**/*.{ts,tsx}", "src/hooks/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/lib/appwrite/client", "**/lib/appwrite/tables", "**/lib/appwrite/models", "**/lib/appwrite/storage", "**/lib/db"],
              message: "The Appwrite admin client is server-only (it carries the API key). Use server actions instead.",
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
