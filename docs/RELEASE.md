# Release checklist

**Status (2026-11-28):** the owner approved a public repository; the code is pushed to github.com/qiankuanggg-eng/game-designer-studio. **The hosted demo and the license are still open.**

## Decisions needed first

- [ ] **License**: none chosen yet, so all rights are reserved. Options: MIT, Apache-2.0, or keep it proprietary.
- [x] **Repository**: public, `qiankuanggg-eng/game-designer-studio`.
- [ ] **Demo hosting**: GitHub Pages, Netlify or Vercel (all have free static tiers; check the current terms yourself).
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
