const js = require("@eslint/js");
const globals = require("globals");
const react = require("eslint-plugin-react");
const jsxA11y = require("eslint-plugin-jsx-a11y");
const importPlugin = require("eslint-plugin-import");

module.exports = [
  {
    ignores: ["build/**", "node_modules/**", "coverage/**", "cloudflare/node_modules/**", "cloudflare/.wrangler/**"],
  },
  js.configs.recommended,
  {
    // React app bundled by Vite.
    files: ["src/**/*.{js,jsx}"],
    plugins: { react, "jsx-a11y": jsxA11y, import: importPlugin },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.jest, process: "readonly" },
    },
    settings: { react: { version: "detect" } },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs["jsx-runtime"].rules,
      ...jsxA11y.configs.recommended.rules,
      "react/prop-types": "off",
      "import/no-unresolved": "off",
      "import/no-duplicates": "warn",
      // React 17+ JSX runtime: an unused `import React` is harmless.
      "no-unused-vars": ["warn", { args: "none", ignoreRestSiblings: true, varsIgnorePattern: "^React$" }],
    },
  },
  {
    // shadcn/ui primitives receive their content through props and use cmdk's
    // own attributes, which these rules cannot see.
    files: ["src/components/ui/**/*.{js,jsx}", "src/hooks/use-toast.js"],
    rules: {
      "jsx-a11y/heading-has-content": "off",
      "jsx-a11y/anchor-has-content": "off",
      "react/no-unknown-property": ["error", { ignore: ["cmdk-input-wrapper"] }],
      "no-unused-vars": "off",
    },
  },
  {
    // Tests load server modules with require().
    files: ["**/*.test.js", "src/setupTests.js"],
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
  },
  {
    // Vercel functions, shared server libraries and tooling run on Node (CommonJS).
    files: ["api/**/*.js", "lib/**/*.js", "test/**/*.js", "*.config.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: { ...globals.node },
    },
    rules: {
      "no-unused-vars": ["warn", { args: "none", ignoreRestSiblings: true }],
    },
  },
  {
    // Vite configuration (Node, ES modules).
    files: ["*.config.mjs"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.node } },
  },
  {
    // Cloudflare Worker (ES modules, Workers runtime).
    files: ["cloudflare/**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.serviceworker },
    },
  },
];
