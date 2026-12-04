# TODO

## 已完成（v0.3.0，npm 首版已发布 `@ttxs69/dsh-trust-device@0.3.0`，2026-12-04）

- [x] owner-only 精确路由 `/api/__trust/status`、`/api/__trust/renew`；侧栏入口 + 面板
- [x] 二维码编码器 v1–v10（与 qrcode 参考库逐字节一致）；`npm test`
- [x] `cookieMaxAgeDays` 90 + 滑动续期；面板显示剩余天数
- [x] iOS PWA：`/__trust/pwa` 登录页 + manifest（start_url 带 token）
- [x] 面板精简；亮色主题可读；所有路由注册走 `ctx.effect`；设备日志；旧 bundle 自愈
- [x] `test/e2e.mjs`；i18n zh/en
- [x] 改名为 `@ttxs69/dsh-trust-device`；`ci.yml` + `release.yml`（OIDC Trusted Publishing + provenance）；README Releasing；本机 web profile 已重新 link

## 进行中：收录到 awesome-dsh-plugin

- [x] npm Trusted Publisher 配好（须勾选 Allow npm publish）；CI OIDC 发布验证通过：`0.3.1`，provenance 已入透明日志
- [x] registry `latest=0.3.1`、tarball 200、npmmirror 同步；干净 profile `dsh plugin add @ttxs69/dsh-trust-device` 安装成功
- [x] 仓库加 `dsh-plugin` topic；GitHub Release v0.3.1
- [ ] 仓库满 1 天后（北京时间 2026-12-05 03:52 之后）向 awesome-dsh-plugin/awesome-dsh-plugin 提 PR：只加 `data/plugins/ttxs69__dsh-trust-device.yml`（category `remote`，条目内容在 /tmp/ttxs69__dsh-trust-device.yml）；不手改 README；PR 后只留一条评论

## 工程化（2026-12-04 记录，按此顺序做）

- [ ] 1. 工程配置：lint + test + typecheck 接线（一个命令跑全部，CI 复用）。先定工具：Biome（lint+format 一体）或 ESLint+Prettier；`npm run check` = lint + test + check:readme，TS 迁移后加 typecheck。先于迁移做，lint 在重写时兜底。
- [ ] 2. 迁移到 TypeScript：`lib/index.mjs` → `src/index.ts`，`lib/client.js` → `src/client.tsx`（React.createElement 可保留）。前提要先确认 DSH 插件的加载方式：`dsh.client.inject` 直接注入源文件、`dsh.bundle.patch` 指向包内文件——TS 需要构建步骤产出 `lib/`（`files` 仍只发构建产物；`dsh plugin add` 会跑 `pnpm install`，确认 `prepare`/`prepublishOnly` 是否执行），以及宿主 API 的类型从哪来（`@deepseek-ai/*` 作 peerDependencies + `peerDependenciesMeta` optional，参考 awesome 贡献指南里的 peer range 写法）。二维码编码器及其逐字节测试是迁移的安全网，先迁它。
- [ ] 3. AGENTS.md：写清规范——目录结构、`npm run check` 是唯一质量门、conventional commits、README 双语配对规则（改一侧必须改另一侧，`check:readme` 会拦）、安全模型红线（不存不造 token、路由必须经 `ctx.effect`、`/__trust/*` 公开路由不得含秘密）、发版流程（tag 触发，首版 OIDC 限制已过去）。

## 之后

- [ ] v11+ 二维码（仅当授权 URL 显著变长；当前 ~100 字符 = v6）

（压缩后继续用）

- DSH web 进程由用户在 fish 终端手动启动（pid 81856，2026-12-04 08:44），launch token 只在该终端；服务端验证用已签发 cookie：`-b /tmp/dsh-cookie7.txt`（对 ts.net 主机名有效，跨 DSH 重启有效）
- 已链接包的 host 侧改动 HMR 不替换：必须 remove + add；改 `~/.dsh/profiles/web/cordis.patch.yml` 的 connection 配置会 HMR 重载 connection 并断开当前会话
- 不要用后台 `terminal_send` 控制 pty 里的前台进程（作业结束会 SIGTERM 它）；本地首发用 `nohup script -q <log> npm publish --access public </dev/null &`，从日志里取 auth/cli 链接给用户；本地不能加 `--provenance`
- DERP：900 sg（derp.huisa.win）、901 hz（derp-hz.huisa.win:8443，阿里云杭州 218.244.143.45，自建 LE 证书 acme.sh DNS-01，cron 续期）；两端 home DERP = hz；40 分钟监控零翻动
- Playwright 可用：`createRequire('/Users/sarace/jobsync/package.json')` + `chromium.launch({channel:'chrome', args:['--no-proxy-server']})`
