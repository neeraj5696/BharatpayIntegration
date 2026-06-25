import js from "@eslint/js";
import globals from "globals";

export default [
  js.configs.recommended,
  { 
    files: ["**/*.{js,cjs}"], 
    languageOptions: { 
      globals: {
        ...globals.browser,
        ...globals.node
      },
      sourceType: "commonjs"
    } 
  },
  {
    files: ["**/*.mjs"],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node
      },
      sourceType: "module"
    }
  }
];
