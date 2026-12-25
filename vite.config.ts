import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

// TanStack's SSR hydration currently emits inline bootstrap scripts. Restrict
// external scripts to this origin and prohibit inline event handler attributes.
// The static documentation can enforce a stronger, inline-script-free policy.
const policy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://i1.rgstatic.net",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");
const headers = {
  "content-security-policy": policy,
  "strict-transport-security": "max-age=86400",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  ...(process.env.SEISMICENHANCE_STAGING === "true"
    ? { "x-robots-tag": "noindex, nofollow" } : {}),
};

export default defineConfig({
  plugins: [
    tsconfigPaths(),
    tailwindcss(),
    tanstackStart({ server: { entry: "server" } }),
    nitro({
      preset: "node-server",
      routeRules: {
        "/**": { headers },
        "/documentation.html": {
          headers: { ...headers, "content-security-policy": policy.replace("script-src 'self' 'unsafe-inline'", "script-src 'self'") },
        },
      },
    }),
    viteReact(),
  ],
  resolve: { dedupe: ["react", "react-dom", "@tanstack/react-router"] },
});
