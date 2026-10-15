import { createEslintConfig } from "@crm/config/eslint";

// demo/ is a separate Vite project (concept page and clickable demo on synthetic data) with its own toolchain.
export default createEslintConfig({ tsconfigRootDir: import.meta.dirname, ignores: ["demo/**"] });
