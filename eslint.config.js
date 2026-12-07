import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      // React JSX 已由 tsconfig react-jsx 支持，不需要额外配置
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-explicit-any": "warn",
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "no-alert": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name=/^(title|onDragEnter|onDragOver|onDragLeave|onDrop)$/]",
          message: "Use data-hint for tooltips and Tauri onDragDropEvent for file drops.",
        },
      ],
    },
  },
  {
    ignores: ["dist/", "src-tauri/", "node_modules/", ".uploads/"],
  },
);
