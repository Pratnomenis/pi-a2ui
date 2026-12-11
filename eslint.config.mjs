import eslint from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  {
    ignores: [
      "dist/**",
      "coverage/**",
      "schemas/**",
      "catalogs/**",
      "tests/fixtures/**",
      "artifacts/**",
      ".research/**",
      ".superpowers/**",
    ],
  },
  eslint.configs.recommended,
  { languageOptions: { globals: globals.nodeBuiltin } },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
);
