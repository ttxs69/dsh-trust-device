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

- [x] 1. 工程配置：Biome（lint+format，对齐仓库既有风格：单引号/无分号/2 空格），`npm run check` = lint + test + check:readme，CI 复用；typecheck 在第 2 步加入 check。
- [x] 2. 迁移到 TypeScript（`src/*.ts` + tsdown，`lib/` 为提交的构建产物，`npm run check` 守住产物一致）；QR 改用 `qrcode-generator`（替代手写编码器；覆盖其 Latin-1 默认编码为 UTF-8）；宿主对链接目录的 host 半边不热重载，需重启 `dsh web`。
- [x] 2b. TS 配置审查修正：删掉指向不存在 `lib/index.d.ts` 的 `types` 字段（dts 不生成，无人作为库 import）；tsconfig 加 `erasableSyntaxOnly`（测试靠 Node type stripping 运行，让 tsc 替它把关）；`@types/node` 钉到最低支持的 major `^22`（原 26，比 engines 新 4 个 major）。未动：单 tsconfig 混 Node/DOM（三个源文件不值得拆）、tsconfig target 与 tsdown 不一致（noEmit 下无影响）。
- [x] 3. AGENTS.md：改动前的阅读顺序、目录与边界（只改 src/、lib 是产物、宿主侧不热重载、信封由 tsdown 提供）、安全红线、唯一质量门、README 配对与四份跟踪文档分工、提交与发版规则。

## 发版与治理（2026-12-04 记录）

- [x] 0. correct 审查：hook + check:pack + README 标签检查 + bundle 形状测试，各一个提交；未自动化的规则列在 AGENTS.md 规则表末行

- [x] 发 **0.4.0**：已由 CI（Trusted Publishing + provenance）发布，tag `v0.4.0`，GitHub Release 已建。
- [ ] 签名 git tag（Scorecard Signed-Releases）：等用户网络恢复后做——`gh auth refresh -h github.com -s admin:ssh_signing_key`（需浏览器确认）→ `gh ssh-key add ~/.ssh/id_ed25519.pub --type signing` → 本地 `git config gpg.format ssh` + `user.signingkey ~/.ssh/id_ed25519.pub` → 下次发版用 `git tag -s`
- [ ] 强制 PR + review（Scorecard Code-Review）：会改变直推 main 的方式，需用户决定后再做
- [x] `qrcode-generator` 供应链风险（Scorecard 1.5）：决定**不 vendor**，记为已知风险；缓解 = 零依赖 + 内联 + OSV + 测试覆盖其输出
- [x] 重启 `dsh web`：已迁到 LaunchAgent（见 EVENTS）。0.4.1 的 pwa 页修复需再 restart 一次加载
- [ ] （旧条目）重启 `dsh web`：宿主模块已热替换到 0.4.0，但 `/__trust/pwa` 与 manifest 仍由旧 handler 服务（见 EVENTS 2026-12-04 HMR 条）。重启后可用 LaunchAgent（`~/.dsh/bin/dsh-web-service.sh install`）。
- [x] `regPublic` 热重载：在重启后的宿主上实测干净（无 duplicate）；之前的 duplicate 来自旧进程遗留泄漏，结论已在 EVENTS 更正
- [x] 开发循环：README 两侧写入 `hmr.root` + `tsdown --watch`；profile patch 已开 root
- [x] 配置 schema：`@deepseek-ai/schemastery@^3.19`（官方、MIT、周下载 142 万、依赖 cosmokit + standard-schema/spec）
- [ ] （旧条目）`regPublic` 对热重载不安全：新 apply 先于旧 effect 释放。候选修法：注册失败时在旧实例卸载后重试一次（`setTimeout`），重启后在受控环境下验证；或向上游确认 `_reload` 顺序是否应先卸载
- [ ] 开发循环：`tsdown --watch` + `dsh-client-hmr`（客户端原地替换）；把 `CLIENT_BUILD` 自愈降为兜底并在 README 说明
- [ ] 配置 schema：用 `@deepseek-ai/schemastery` 定义 `Config`（config 文档"配置错误要响亮"）；引入首个运行时依赖前走供应链基线

## 之后

- [x] README Copy address 事实错误已修（`b1e681e`）：它复制不带 token 的 `advertisedUrl`，给已登录设备用，不能打开安装页
- [x] 推送 main（2026-12-04 15:2x，c2ac2d7..b1e681e）
- [x] 开发循环最终形态：`npm run dev` + `dev.patch.yml`；个人 skill `dsh-plugin-dev` 记录通用流程
- [ ] 用 `/maintain-verification-skill` 定期核对 `.agents/skills/verify-dsh-trust-device/features/` 与代码一致（上次：2026-12-04，4/4 覆盖，改 9 处）

- [ ] v11+ 二维码（仅当授权 URL 显著变长；当前 ~100 字符 = v6）

（压缩后继续用）

- DSH web 进程由用户在 fish 终端手动启动（pid 81856，2026-12-04 08:44），launch token 只在该终端；服务端验证用已签发 cookie：`-b /tmp/dsh-cookie7.txt`（对 ts.net 主机名有效，跨 DSH 重启有效）
- 已链接包的 host 侧改动 HMR 不替换：必须 remove + add；改 `~/.dsh/profiles/web/cordis.patch.yml` 的 connection 配置会 HMR 重载 connection 并断开当前会话
- 不要用后台 `terminal_send` 控制 pty 里的前台进程（作业结束会 SIGTERM 它）；本地首发用 `nohup script -q <log> npm publish --access public </dev/null &`，从日志里取 auth/cli 链接给用户；本地不能加 `--provenance`
- DERP：900 sg（derp.huisa.win）、901 hz（derp-hz.huisa.win:8443，阿里云杭州 218.244.143.45，自建 LE 证书 acme.sh DNS-01，cron 续期）；两端 home DERP = hz；40 分钟监控零翻动
- Playwright 可用：`createRequire('/Users/sarace/jobsync/package.json')` + `chromium.launch({channel:'chrome', args:['--no-proxy-server']})`
