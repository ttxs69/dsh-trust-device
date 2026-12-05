# FEATURES

功能清单：每条写明它做什么、在哪实现、怎么验证。状态：可用 · 实验性 · 进行中 · 计划。

| 功能                                                                                                                  | 状态 | 实现                                                           | 验证                                                     |
| --------------------------------------------------------------------------------------------------------------------- | ---- | -------------------------------------------------------------- | -------------------------------------------------------- |
| 侧栏「远程访问」入口 + 面板（一张二维码一句话，其余在「更多」）                                                       | 可用 | `lib/client.js` `sidebar.footer.action` / `shell.overlay`      | `test/e2e.mjs`                                           |
| 二维码（字节模式 / ECC M，自动选最小版本，UTF-8）                                                                     | 可用 | `src/client.ts`，库 `qrcode-generator` 打进 bundle             | `test/qr.test.ts`：v1–v10 满容量 jsQR 解码、多字节 UTF-8 |
| 已认证链接取自 DSH（`connection.authenticatedUrl`），插件不存不造 token                                               | 可用 | `src/index.ts` `/api/__trust/status`                           | e2e                                                      |
| 滑动续期：按使用天数静默续 Cookie（`renewAfterElapsedDays`，默认 1）                                                  | 可用 | `lib/client.js` `renewSilently`，`/api/__trust/renew`          | `renew.mjs` R0–R3、S1–S2（不在 `test/e2e.mjs` 里）       |
| 会话剩余天数展示 + 立即续期                                                                                           | 可用 | 面板「更多」                                                   | `renew.mjs` R2（剩余天数）、R3（点击立即续期）           |
| iOS 主屏幕 App：公开安装页 + 按安装实例生成的 manifest（`start_url` 带 token）                                        | 可用 | `src/index.ts` `/__trust/pwa`、`/__trust/manifest.webmanifest` | e2e（全新 cookie 罐）                                    |
| 安装页兜底：无 token / 链接失效时提供粘贴表单                                                                         | 可用 | `src/index.ts`                                                 | e2e                                                      |
| 复制二维码链接 / 复制访问地址                                                                                         | 可用 | 面板「更多」                                                   | e2e                                                      |
| i18n：面板跟随 DSH 语言（zh/en），安装页跟随手机语言                                                                  | 可用 | `lib/client.js` STRINGS，安装页内联                            | e2e                                                      |
| 亮色/暗色主题可读（颜色取自宿主侧栏）                                                                                 | 可用 | `lib/client.js`                                                | e2e 对比度断言                                           |
| 旧客户端 bundle 自愈（`clientBuild` 不一致即刷新）                                                                    | 可用 | `lib/client.js`                                                | e2e                                                      |
| 设备日志（build + UA）→ `~/.dsh/logs/trust-device.log`                                                                | 可用 | `src/index.ts`                                                 | 人工                                                     |
| 所有路由注册经 `ctx.effect`，remove 正确释放                                                                          | 可用 | `src/index.ts`                                                 | 人工（曾因泄漏导致 duplicate route）                     |
| 工程化：Biome lint/format、`npm run check` 统一质量门（lint + test + README 配对）                                    | 可用 | `biome.json`、`package.json` scripts                           | CI `ci.yml` 跑的就是 `npm run check`                     |
| TypeScript + tsdown 构建、typecheck、产物一致性检查进 `npm run check`                                                 | 可用 | `src/`、`tsconfig.json`、`tsdown.config.ts`                    | `npm run check`（CI 同一条命令）                         |
| AGENTS.md 规范                                                                                                        | 可用 | `AGENTS.md`                                                    | —                                                        |
| 安全与供应链基线：Dependabot、CodeQL、OSV、Scorecard 发布、action 固定 SHA、SECURITY.md                               | 可用 | `.github/`                                                     | CI 每次 push 跑 OSV；Scorecard 每周                      |
| 验证技能 `.agents/skills/verify-dsh-trust-device/`：doctor 预检 + 4 个功能的 Playwright 驾驭配方 + 证据规范           | 可用 | `scripts/verify-doctor.sh`、`features/*.md`                    | 对真实宿主跑过 `npm run test:e2e`，证据在 `/tmp/pw-*`    |
| 配置 schema（`@deepseek-ai/schemastery`）：`renewAfterElapsedDays` 0.25–365、默认 1，非法值在加载时失败而不是静默回退 | 可用 | `src/index.ts` `Config`                                        | `test/apply.test.ts`                                     |
| v11+ 二维码                                                                                                           | 不做 | 仅当授权 URL 显著变长                                          | —                                                        |
