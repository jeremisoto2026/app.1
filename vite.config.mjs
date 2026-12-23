import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv, transformWithOxc } from "vite";
import react from "@vitejs/plugin-react";

const root = path.dirname(fileURLToPath(import.meta.url));

// The app reads process.env.REACT_APP_*. Only that prefix reaches the browser
// bundle: server secrets have other names and must never be exposed here.
export function getClientEnv(env) {
  const clientEnv = Object.fromEntries(
    Object.entries(env).filter(([key]) => key.startsWith("REACT_APP_"))
  );
  // Vercel only fills REACT_APP_VERCEL_ENV for Create React App projects. The
  // app needs it to keep Preview away from the Production Firebase project.
  // An explicit "preview" always wins, so a preview site published as the
  // Production target of its own Vercel project can still avoid the real data.
  const candidates = [env.REACT_APP_VERCEL_ENV, env.VERCEL_ENV, env.VITE_VERCEL_ENV].filter(Boolean);
  const vercelEnv = candidates.includes("preview") ? "preview" : env.VERCEL_ENV || candidates[0] || "";
  if (env.VERCEL && !vercelEnv) {
    throw new Error("VERCEL_ENV is not available in this build. Enable Vercel system environment variables.");
  }
  if (vercelEnv) clientEnv.REACT_APP_VERCEL_ENV = vercelEnv;
  return clientEnv;
}

// Components use JSX inside .js files, which Vite only parses in .jsx files.
const jsxInJs = {
  name: "jsx-in-js",
  enforce: "pre",
  transform(code, id) {
    const file = id.split("?")[0];
    if (!file.startsWith(path.resolve(root, "src").replace(/\\/g, "/")) || !file.endsWith(".js")) return null;
    return transformWithOxc(code, file, { lang: "jsx", jsx: { runtime: "automatic" } });
  },
};

export default defineConfig(({ mode }) => {
  const clientEnv = getClientEnv({ ...loadEnv(mode, root, ""), ...process.env });
  return {
    root,
    plugins: [jsxInJs, react()],
    resolve: { alias: { "@": path.resolve(root, "src") } },
    define: {
      "process.env.NODE_ENV": JSON.stringify(mode === "production" ? "production" : mode),
      "process.env.PUBLIC_URL": JSON.stringify(""),
      ...Object.fromEntries(
        Object.entries(clientEnv).map(([key, value]) => ["process.env." + key, JSON.stringify(value)])
      ),
      // Any variable that is not set reads as undefined.
      "process.env": "({})",
    },
    optimizeDeps: { rolldownOptions: { moduleTypes: { ".js": "jsx" } } },
    server: { port: Number(process.env.PORT) || 3000 },
    build: { outDir: "build", assetsDir: "static", sourcemap: false },
  };
});
