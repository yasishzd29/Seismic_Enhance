# SeismicEnhance

Browser-based SEG-Y enhancement and interpretation workstation. The workstation, seismic algorithms, documentation, and UI continue to use their existing source. React, TanStack Start, Vite, Tailwind, Nitro and npm provide an independent build.

## Local development (Node 24)

```sh
npm ci
npm run dev
npm run typecheck
npm test
npm run build
npm run test:smoke
npx playwright install chromium
npm run test:browser
npm start
```

The production server serves `.output/` on Node (default port 3000). Set `HOST=0.0.0.0` and `PORT` to suit the hosting platform. Uploaded profiles and scientific calculations remain browser-local; the public MCP endpoint only exposes app metadata. It grants no GitHub or deployment permissions.

## Independent staging and release

- Branch: `migration/independent-hosting`; base: the original repository commit `d729aba11ea8759bb4558f1f441f9a3f1f5b0b4f`.
- GitHub Actions validates pushes to migration/feature branches, pull requests and manual runs. It checks dependency installation, type checking, synthetic seismic tests, compilation and production HTTP/MCP smoke tests and Chromium interactions (demo, AGC, PNG export, synthetic SEG-Y import and CSV export). It uploads a portable staging Node build with the noindex header; it does **not** deploy or change DNS.
- For a staging deployment, the branch includes `render.yaml`, specifying a new Render Node service in Frankfurt, the free compute plan, the migration branch, the checked-in Node 24 version, a production build, and the root health check. Automatic deployment is disabled until the owner enables it. Review the free-plan limits before creation; don't add any custom domain or DNS record. Render supplies the temporary URL and PORT.
- In the Render Dashboard, create a **new Blueprint**, select this GitHub repository and explicitly choose `migration/independent-hosting` with Blueprint path `render.yaml`. Review the plan before applying. Do not select or edit an existing production service. The staging build sets an X-Robots-Tag noindex header; this is not authentication, and staging is public. Do not upload confidential seismic data to a public preview.
- Alternatively use a new manually configured Render web service with the same branch, build/start commands and environment variables as the Blueprint. The provided Dockerfile remains available for other independent Node deployments.
- Verify home/workstation, demo, a non-confidential SEG-Y, gain and filters, attributes, horizon and fault picks, export formats, mobile view, documentation, sitemap and MCP against the existing release. Run representative regression comparisons for scientific outputs before production.
- After owner approval only: merge reviewed PR, enable automatic deployment from approved main commits to the new host, verify TLS/domain redirects and switch DNS using the host's records. Preserve old DNS records and Lovable hosting until the new site is proven reliable. If a rollback is needed, restore prior DNS/host and previous release; do not rewrite Git history.

## Maintain via ChatGPT / GitHub

Authorize repository-specific GitHub write access using the supported GitHub integration or a secure GitHub CLI login. Ask ChatGPT to make changes in a new branch, run CI, and create a pull request. Inspect the diff, technical results and preview before merging. Never paste passwords or access tokens into chat. Protect main with required checks and review; no force pushes or direct production changes. Do not use any non-public seismic files in CI.

## Migration notes

- The proprietary build wrapper is replaced by standard Vite, TanStack, Tailwind, and Nitro plugins (Node server preset).
- npm is the sole supported package manager. The old npm lockfile was inconsistent with the manifest, so it was refreshed; no seismic source changes were made. `fft.js` remains version 4.0.4.
- Removed platform metadata and proprietary error collection; React/server console error handling is retained. The social-preview asset is now a locally hosted copy of the existing favicon artwork.
- Public MCP `/mcp` now uses the official MCP SDK; tested both read-only tools. The proprietary `/.mcp/*` and OAuth discovery routes are removed. Clients using these nonstandard routes must switch to standard MCP; authentication is not introduced because tools only disclose public static metadata. No file uploads or execution are exposed.
- Standard browser font/CDN assets in existing documentation are unchanged; these are not Lovable dependencies.
- The existing production domain, original main branch and Lovable connection must remain untouched until the owner approves cutover.
