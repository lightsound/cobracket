import { defineConfig } from "vite-plus";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => ({
  plugins: [
    tailwindcss(),
    solid({
      diagnostics: true,
      refresh: mode === "e2e" ? false : undefined,
      performanceTracks: mode === "e2e" ? false : undefined,
      start: {
        devtools: false,
      },
    }),
  ],
  server: {
    port: 3000,
    // IPv4 bind: `host: true` only listens on :::3000, and Cursor's
    // port forward looks for 0.0.0.0:3000.
    host: "0.0.0.0",
  },
  build: {
    target: "esnext",
    assetsInlineLimit: 0,
  },
  // Keep oxfmt off generated, vendored, and tool-managed files: solid2-agent-kit
  // and fallow own theirs (some byte-stable), and the Japanese
  // migration guide is vendored as-is per AGENTS.md.
  fmt: {
    ignorePatterns: [
      "spacetimedb/bindings/**",
      ".github/workflows/**",
      "docs/solid2-migration-from-react-ja.md",
      ".claude/**",
      ".cursor/**",
      ".agents/**",
      ".deepsec/**",
      ".mcp.json",
      "CLAUDE.md",
      "AGENTS.md",
    ],
  },
  lint: {
    ignorePatterns: ["spacetimedb/bindings/**", ".deepsec/**"],
    // Tailwind vocabulary (ADR 0012): reads src/theme.css and fails on any
    // class the theme does not define, with a "Did you mean" repair in the
    // message. Not officially Solid-aware — it reads `class` the way it reads
    // Vue's — so scripts/shadcn-lint.test.ts pins the forms this repo writes.
    jsPlugins: ["@shadcn/lint", "eslint-plugin-solid"],
    settings: { shadcn: { componentImports: ["^\\.\\.?/"] }, solid: { version: 2 } },
    rules: {
      "shadcn/no-restyle": ["error", { allow: ["layout"] }],
      "shadcn/no-raw-colors": "error",
      "shadcn/no-arbitrary-values": "error",
      "shadcn/no-unknown-classes": "error",
      "shadcn/require-static-classes": "error",
      "shadcn/no-inline-styles": "error",
      "solid/jsx-no-duplicate-props": "error",
      "solid/jsx-no-undef": "error",
      "solid/jsx-uses-vars": "error",
      "solid/no-unassigned-vars": "error",
      "solid/no-unknown-namespaces": "error",
      "solid/validate-jsx-nesting": "error",
      "solid/no-innerhtml": "error",
      "solid/jsx-no-script-url": "error",
      "solid/components-return-once": "error",
      "solid/no-destructure": "error",
      "solid/prefer-for": "error",
      "solid/reactivity": "error",
      "solid/event-handlers": "error",
      "solid/imports": "error",
      "solid/style-prop": "error",
      "solid/no-react-specific-props": "error",
      "solid/self-closing-comp": "error",
      "solid/removed-api": "error",
      "solid/no-single-arg-create-effect": "error",
      "solid/no-store-mutation-outside-setter": "error",
      "solid/no-write-in-pure-computation": "error",
      "solid/no-unused-signal": "error",
      "solid/no-accessor-as-prop": "error",
      "solid/no-boolean-enumerated-attribute": "error",
      "solid/prefer-structured-class": "error",
      "solid/valid-use-server": "error",
      "solid/require-async-server-function": "error",
      "solid/no-invalid-server-capture": "error",
      "solid/no-browser-globals-in-server-function": "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
      denyWarnings: true,
    },
  },
}));
