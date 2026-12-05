# Remote access panel

A signed-in browser user opens **Remote access** from the bottom of the DSH sidebar and gets a dialog with one QR code and a two-line hint (scan, then 分享 → 添加到主屏幕); session details, copy buttons and the version marker sit under **更多**. Colors follow the host theme.

## Sub-features

- `panel-open` the sidebar button opens the dialog.
- `panel-qr` one QR canvas encoding `status.installUrl || status.url` (`src/client.ts:248`): with a launch token that is the absolute `/__trust/pwa?token=…` install link, otherwise the plain authenticated URL (byte mode, ECC M, UTF-8).
- `panel-more` 更多/More reveals 复制二维码链接, 复制访问地址, the version marker, and — only when a session cookie is present — remaining days and 立即续期 (`src/client.ts:319-349`).
- `panel-contrast` text/background contrast ≥ 4.5:1 in the active theme.
- `panel-i18n` labels follow the DSH UI language (zh/en).

## How to get to it (user POV)

- Signed in to DSH web, click **远程访问 / Remote access** at the bottom of the sidebar (on phone widths inside the collapsed sidebar drawer).

## Driving it with Playwright

Preconditions:

- Doctor exit 0; cookie jar valid. A `renewAfterElapsedDays` outside the Config range (0.25–365, step 0.25, `src/index.ts:81-89`) fails plugin load, which the doctor sees as a non-200 status route.

- **Load with an existing cookie.** Create a context, `addCookies({ name, value, domain: 'saraceds-macbook-pro.tail3aa741.ts.net', path: '/', httpOnly: true, sameSite: 'Strict' })` from the jar line, then `goto(HOST + '/')`. The sidebar button attaches within 20 s: `waitForSelector('button[title="远程访问"], button[title="Remote access"]', { state: 'attached' })`.
- **Open.** `setViewportSize({ width: 1024, height: 800 })`, click the button; `[role=dialog] canvas` appears within 15 s (the dialog also carries `aria-label` 远程访问 / Remote access, `src/client.ts:267`).
- **QR present.** Canvas has non-zero size and at least one dark pixel (`getImageData`).
- **更多.** `locator('[role=dialog]').getByText(/^(更多|More)$/).click()`; dialog text matches `/dsh-trust-device v(\d+\.\d+\.\d+|dev)/` — the version comes from `package.json` and falls back to `dev` (`src/index.ts:39-45`). Buttons `(复制二维码链接|Copy QR link)` and `(复制访问地址|Copy address)` are visible.
- **Contrast.** Computed `backgroundColor` / `color` of `[role=dialog]` → WCAG ratio ≥ 4.5.
- **Proof.** `/tmp/pw-A-panel.png` plus log lines A4–A7 from `npm run test:e2e`. Decode the QR before sharing the screenshot.

## Gotchas

- At 390 px width the sidebar button is attached but not visible; widen to ≥1024 px before clicking.
- With a fresh jar the GUI loads only after the install page (see scan-to-install).
- A contrast reading below 4.5 is a real failure, not a harness issue.
- 复制访问地址 copies `advertisedUrl` without a token (`src/client.ts:333-335`); the link that can be pasted into the install form is 复制二维码链接.
