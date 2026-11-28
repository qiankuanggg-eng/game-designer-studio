# Release checklist

**Status (2026-11-28):** public repo pushed; MIT license added; GitHub Pages deployment configured (`.github/workflows/deploy-pages.yml`). The live URL works once Pages is enabled in the repository settings (see below).

## Decisions needed first

- [x] **License**: MIT.
- [x] **Repository**: public, `qiankuanggg-eng/game-designer-studio`.
- [x] **Demo hosting**: GitHub Pages, deployed by GitHub Actions on every push to `main`.

**One-time step (repository owner):** Settings → Pages → Build and deployment → Source: **GitHub Actions**. Then re-run the latest "Deploy to GitHub Pages" workflow (Actions tab → the run → Re-run all jobs), or push any commit.
- [ ] **Author name** to show in the README and on the demo.

## Steps once approved

1. Create the repository on GitHub, then push from your own machine:
   ```bash
   git remote add origin git@github.com:<you>/game-designer-studio.git
   git push -u origin main
   ```
2. Build and deploy the static site. The build uses relative paths and hash routing, so it works from any sub-path. Tested: served from `/gds/`, the sample project, a Combat Lab run and the Web Worker all work.
   ```bash
   npm ci && npm run build   # upload dist/
   ```
   For GitHub Pages: deploy `dist/` (e.g. with the `actions/deploy-pages` workflow, or by pushing `dist/` to a `gh-pages` branch).
3. Smoke-test the hosted URL: open the sample, run 1,000 battles, reload (data persists), export JSON.
4. Add the live URL and the license badge to the README.
5. Optional: re-record the demo video with narration or captions. The current one is a silent 45 s recording.
