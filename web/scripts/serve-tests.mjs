import { build, preview } from "vite";

const outDir = "node_modules/.cache/cubby-web-test";
await build({
  mode: "test",
  logLevel: "warn",
  build: { outDir, emptyOutDir: true },
});
await preview({
  mode: "test",
  logLevel: "error",
  build: { outDir },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
