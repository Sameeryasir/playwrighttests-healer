# Playwright Test Healer (MVP)
Review-first, local, rule-based locator maintenance. It never changes files or makes failing tests pass.

## Run the demo
```sh
npm install
npm run build
npx playwright install chromium
npm run demo
CHANGED_UI=1 npm run demo
```
The first run records a successful baseline; the second intentionally fails and should recommend `page.getByTestId("auth-submit")`. Windows PowerShell: `$env:CHANGED_UI='1'; npm run demo`.

After a failing run, check:
- Console diagnosis (expected vs actual, reason, confidence, `Replace with: ...`)
- `.healer/report.html` (open with `open .healer/report.html`)
- `.healer/report.json`
- Screenshots in `.healer/artifacts/`

## Integrate
Build and run `npm pack`, then install the resulting tarball as a dev dependency in your Playwright project. Add `['playwright-test-healer']` to the reporter array. Instrument selected click actions:
```ts
import {createHealer} from 'playwright-test-healer/fixture';
test('login', async ({page}, info) => {
  const healer = createHealer(page, info);
  try {
    await page.goto('/login');
    await healer.click('login-submit', 'button', 'Login');
    await expect(page.getByRole('heading',{name:'Dashboard'})).toBeVisible();
  } finally { await healer.flush(); }
});
```
Run with normal Playwright commands. Keep step keys and test identities stable.

Reports:
- `.healer/report.html` — readable diagnosis (what changed, confidence, alternatives, DOM snippet, screenshot)
- `.healer/report.json` — same data for tools/CI
- `.healer/baselines/` — last successful fingerprints
- `.healer/artifacts/` — failure screenshots

Reporter options: `baselineDir`, `reportFile`, `htmlReportFile`, `artifactDir`. Store trusted baselines as CI artifacts if needed; do not blindly accept baseline changes. Add `.healer/` to `.gitignore` if snapshots may contain private UI text. Candidate names can contain sensitive text; review retention and access. No external API or AI.

Diagnosis includes: expected vs found, plain-language reason (e.g. Label renamed), confidence High/Medium/Low, score explanation, top alternatives, page URL/title/step, and a copy-ready `Replace with:` locator line.

## Scope and limitations
MVP supports instrumented role/name click actions, not arbitrary existing locators or automatic trace parsing. Missing elements may be real regressions; a suggestion is not proof of equivalent behavior. Scores are heuristics, not probabilities. Candidate fingerprinting uses approximate names, default data-testid, limited roles and the main document only; complex ARIA names, iframes, shadow DOM and custom test IDs need further support. No automatic code patches or reruns. Failed assertions and non-missing click failures remain failures. Use one reporter process per report destination. Review suggestions and rerun original assertions manually.

## Tests
`npm test` runs offline-capable matcher unit tests after TypeScript compilation. Install dependencies first on a normal workstation.
