"use strict";

const js = require("@eslint/js");
const { defineConfig, globalIgnores } = require("eslint/config");
const prettier = require("eslint-config-prettier/flat");
const reactHooks = require("eslint-plugin-react-hooks");
const globals = require("globals");
const tseslint = require("typescript-eslint");

module.exports = defineConfig([
  globalIgnores([
    "build/",
    "server-build/",
    "dist/",
    "data/",
    "public/",
    "**/__generated__/",
    "server/version.ts",
  ]),
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
  js.configs.recommended,
  {
    rules: {
      // "== null" is allowed, as it checks for both null and undefined.
      eqeqeq: ["error", "smart"],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-var": "error",
      "prefer-const": "error",
    },
  },
  {
    files: ["**/*.js", "bin/dungeon-revealer"],
    languageOptions: { sourceType: "commonjs", globals: globals.node },
    rules: {
      camelcase: "error",
      strict: ["error", "global"],
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommended],
    rules: {
      // There are still too many usages of any.
      "@typescript-eslint/no-explicit-any": "off",
      // Required for extending the global JSX namespace.
      "@typescript-eslint/no-namespace": ["error", { allowDeclarations: true }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": [
        "error",
        { additionalHooks: "(useAsyncEffect)" },
      ],
    },
  },
  prettier,
]);
