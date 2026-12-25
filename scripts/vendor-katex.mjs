// Copy the lockfile-managed browser distribution before Vite's public asset pass.
// Generated assets are deliberately not committed to Git.
import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";
const source = resolve("node_modules/katex");
const target = resolve("public/vendor/katex");
await rm(target, { recursive: true, force: true });
await mkdir(resolve(target, "contrib"), { recursive: true });
for (const name of ["katex.min.js", "katex.min.css", "contrib/auto-render.min.js", "fonts"]) {
  await cp(resolve(source, "dist", name), resolve(target, name), { recursive: true });
}
await cp(resolve(source, "LICENSE"), resolve(target, "LICENSE"));
