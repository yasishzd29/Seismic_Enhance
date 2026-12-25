<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Independent migration workflow

Work on a separate migration or feature branch; do not push to, merge into, or rewrite the currently deployed branch without explicit owner approval. Do not change DNS, hosting, or the Lovable integration without owner approval. Validate changes using npm ci, npm run typecheck, npm test, npm run build, npm run test:smoke, and npm run test:browser (after installing Chromium). Preserve the seismic processing modules and UI unless a specific scientific or interface change is requested. Never commit secrets, proprietary seismic data, local sessions, or generated build artifacts.
