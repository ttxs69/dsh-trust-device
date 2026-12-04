# PROGRESS

已完成的工作，按时间倒序。每条带 commit，细节看 commit 本身；待办看 [TODO.md](TODO.md)，功能清单看 [FEATURES.md](FEATURES.md)，带日期的事件看 [EVENTS.md](EVENTS.md)。

## 2026-12-04

- **发布 0.4.0**（`48b8762`，tag `v0.4.0`）：TypeScript 构建产物首次经 npm 发布；registry `latest=0.4.0`，tarball 200，带 provenance attestation。首次打 tag 因 TODO.md 未格式化被 `npm run check` 拦下，修正后重打。
- **供应链与安全基线**（`aed136f`、`30feacd`）：Dependabot（npm + actions，周更）；CI 加 OSV 扫描（`npm audit` 0、OSV 0）；CodeQL `security-extended`（push/PR/周更）；OpenSSF Scorecard 发布到 scorecard.dev；所有 action 按 commit SHA 固定；`main` 禁止 force-push 和删除；`SECURITY.md`（私下报告渠道 + 漏洞范围）。本地 Scorecard：本仓库 6.0（新仓库固有项：Maintained/Contributors/Code-Review=0），`qrcode-generator` 1.5（无 CI/无签名发布的个人仓库风格；零依赖、代码稳定、已内联、OSV 干净作为缓解）。
- **工程化第 3 步：AGENTS.md**。按 writing-for-agents 的结构写：步骤（改动前读什么）→ 参考（边界/红线/质量门/文档配对/发版），四份跟踪文档各有明确分工和“每次提交至少更新一份”的规则。
- **工程化第 2 步：TypeScript 迁移**。`src/index.ts` / `src/client.ts` / `src/pwa-page.ts`，tsconfig 对齐 `dsh-usage-state`（strict + noUncheckedIndexedAccess），tsdown 产出 `lib/index.js`（ESM）和 `lib/client.js`（模块加载器信封）；`npm run check` 加入 typecheck、build、`verify:artifacts`。QR 编码器从手写 290 行换成 `qrcode-generator`（打进 bundle，61 KB / gzip 14 KB），测试改为 jsQR 解码 + 尺寸断言，新增 `apply.test.ts` 用假宿主覆盖路由/状态/manifest/Cookie 解析。真实宿主 e2e 通过。
- **发现并修复**：`qrcode-generator` 默认 `stringToBytes` 是 Latin-1，非 ASCII 会被破坏——client 里覆盖为 UTF-8；面板主题色原先按写死的中文 title 找按钮，英文界面下会失配——改为按当前语言的 title 查找。
- **工程化第 1 步**（`0e639f7`…`8942d5f`）：Biome 2.6 lint+format（配置沿用仓库既有风格），修掉 4 处真实问题（QR 位打包里的逗号表达式、forEach 返回值、未用的 `fmtDay`、未用的掩码参数），`npm run check` 作为唯一质量门并接入 CI；新增 PROGRESS / FEATURES / EVENTS 三份跟踪文档。
- **npm 发布链路**：首版 `0.3.0` 手动发布（npm 不支持新包用 OIDC 首发）；`0.3.1` 由 GitHub Actions 通过 Trusted Publishing + provenance 发布（`a1892d1`）。CI：`ci.yml`（npm ci / test / pack 预检 / README 配对检查），`release.yml`（tag → 版本校验 → publish）。
- **改名** `dsh-trust-device` → `@ttxs69/dsh-trust-device`（`29a6176`）。
- **README 重构**：按 readme-optimization 记分卡改为漏斗结构（`9075199`）；按流行 README 样板加 tagline/截图/Features/Troubleshooting（`3778a99`）、How it works / When not to use（`b5a2ccd`）；中文版 `README.zh.md` + 配对检查（`4941217`）。
- **README 事实修正**：前置条件改为“浏览器用 http 可行，PWA/剪贴板需 HTTPS”（`5b2278b`）；首次安装改为“扫一次码即可”（`788ffe4`）；Tailscale 定位为最简路线并给出替代（`9c9d64c`）。
- **v0.3.0**（`b0f9154`）：i18n zh/en、`renewAfterElapsedDays` 配置、e2e 加固。
- **更早**：二维码编码器 v1–v10 与 qrcode 库逐字节一致；`/api/__trust/status|renew`；`/__trust/pwa` + manifest；面板精简与亮色主题；路由经 `ctx.effect`；设备日志；clientBuild 自愈。
