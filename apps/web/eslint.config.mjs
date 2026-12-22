import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Business rules must not depend on a framework, a database or Firebase.
    files: ["domain/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: [
            "next", "next/*", "react", "react-dom", "react-dom/*",
            "drizzle-orm", "drizzle-orm/*", "pg", "firebase", "firebase/*",
            "firebase-admin", "firebase-admin/*",
            "@/server/*", "@/lib/*", "@/app/*", "@/components/*", "@/hooks/*",
            "**/server/**", "**/lib/**", "**/app/**", "**/components/**", "**/hooks/**",
          ],
          message: "Code in domain/ must stay free of frameworks, databases and Firebase.",
        }],
      }],
    },
  },
  {
    // Server code holds database access. It must never reach the browser.
    files: ["components/**", "hooks/**", "lib/**", "app/**/*.tsx"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["@/server/*", "**/server/**"],
          message: "Screens must call the API instead of importing server code.",
        }],
      }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
