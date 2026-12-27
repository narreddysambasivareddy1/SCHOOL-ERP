# End-to-end smoke tests (Playwright)

Read-only checks against a running stack. They do not start servers, touch `.env`, or change data.

```powershell
cd e2e
npm install
npx playwright install chromium
$env:E2E_PASSWORD = '<demo password>'     # never store it in a file
npx playwright test
npx playwright show-report
```

Optional: `E2E_BASE_URL` (default `http://localhost:8380`, the nginx port in `.env`), `E2E_SCHOOL_CODE` (default `bright-future`).

For every demo role it opens each side-menu page and reports console errors, failed API calls (4xx/5xx),
blank pages, and horizontal overflow at desktop, tablet and mobile widths. Screenshots are saved in `e2e/screens/<role>/`.
