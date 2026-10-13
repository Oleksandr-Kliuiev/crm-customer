/**
 * Shared ESLint flat config for all workspace packages and apps.
 * Usage (eslint.config.js): `export default createEslintConfig({ tsconfigRootDir: import.meta.dirname });`
 */
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import nextPlugin from "@next/eslint-plugin-next";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import { designClassesRule } from "./design-classes.js";
import { moduleBoundariesRule } from "./module-boundaries.js";
import { uiAttributeLiteralsRule } from "./ui-attribute-literals.js";

export const crmPlugin = {
  meta: { name: "crm" },
  rules: {
    "module-boundaries": moduleBoundariesRule,
    "design-classes": designClassesRule,
    "ui-attribute-literals": uiAttributeLiteralsRule,
  },
};

/**
 * @param {{ tsconfigRootDir: string, ignores?: string[] }} options
 */
export function createEslintConfig({ tsconfigRootDir, ignores = [] }) {
  return defineConfig(
    globalIgnores([
      "**/node_modules/",
      "**/dist/",
      "**/.next/",
      "**/coverage/",
      "**/playwright-report/",
      "**/test-results/",
      ...ignores,
    ]),
    js.configs.recommended,
    tseslint.configs.strictTypeChecked,
    {
      languageOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        globals: globals.node,
        parserOptions: { projectService: true, tsconfigRootDir },
      },
      linterOptions: { reportUnusedDisableDirectives: "error" },
      plugins: { crm: crmPlugin },
      rules: {
        "crm/module-boundaries": "error",
        "no-console": "error",
        eqeqeq: ["error", "always"],
        "@typescript-eslint/consistent-type-imports": "error",
        "@typescript-eslint/no-import-type-side-effects": "error",
        "@typescript-eslint/switch-exhaustiveness-check": "error",
        "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      },
    },
    {
      // React code: hooks rules (incl. React Compiler diagnostics) and browser globals. `.ts` files are included:
      // hook modules (`use-*.ts`, theme/store.ts) live there too.
      files: ["apps/staff/**/*.{ts,tsx}", "apps/public/**/*.{ts,tsx}", "packages/ui/**/*.{ts,tsx}"],
      ...reactHooks.configs.flat["recommended-latest"],
      languageOptions: { globals: { ...globals.browser } },
    },
    {
      // UI code: classes that break focus visibility or contrast (docs/design/tokens.md §10).
      files: ["apps/staff/**/*.{ts,tsx}", "apps/public/**/*.{ts,tsx}", "packages/ui/**/*.{ts,tsx}"],
      rules: { "crm/design-classes": "error" },
    },
    {
      // Next.js apps: framework rules (links, scripts, images, head usage).
      files: ["apps/staff/**/*.{ts,tsx}", "apps/public/**/*.{ts,tsx}"],
      plugins: { "@next/next": nextPlugin },
      rules: { ...nextPlugin.configs.recommended.rules, ...nextPlugin.configs["core-web-vitals"].rules },
      settings: { next: { rootDir: ["apps/staff/", "apps/public/"] } },
    },
    {
      // UI strings come only from the message catalogs (design-system §10.2). `jsx-no-literals` checks child text and
      // ignores props (class names, ids); `crm/ui-attribute-literals` covers user-facing attributes (aria-label,
      // title, alt, placeholder, …).
      files: ["apps/staff/src/**/*.tsx", "apps/public/src/**/*.tsx"],
      plugins: { react },
      rules: { "react/jsx-no-literals": ["error", { noStrings: true, ignoreProps: true }] },
    },
    {
      files: ["apps/staff/src/**/*.tsx", "apps/public/src/**/*.tsx", "packages/ui/src/**/*.tsx"],
      rules: { "crm/ui-attribute-literals": "error" },
    },
    {
      files: ["**/*.test.ts", "**/__int__/**", "tools/**"],
      rules: { "no-console": "off" },
    },
  );
}
