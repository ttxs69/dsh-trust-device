# TODO

## 已完成（2026-12-17，扫码链接跨 DSH 重启）

- [x] 定位「重启后二维码失效」的根因：DSH 每次启动换 launch token，旧插件把带 token 的安装链接直接放进二维码；DSH 自己的浏览器 Cookie 本来就跨重启有效
- [x] 持久链接：插件随机 256 位签名密钥写入 DSH 凭据 grant `dsh-trust-device/link`，用 HMAC-SHA256 派生 43 字符公开链接 token；`/__trust/enter` 校验后 302 到宿主当前签名 URL，由 DSH 自己发会话 Cookie
- [x] 面板 status 的 `installUrl`、二维码、manifest、安装页全部改用持久链接；DSH 启动 token 仍只从宿主签发的链接读取，不落盘、不进二维码；老版本剪贴板里的 `?token=` 不再自动兑换
- [x] 「更多 → 重置链接」：两次点击确认，POST `/api/__trust/rotate` 换密钥使旧链接立即 401；已登录 DSH 会话不受影响；失败时按钮解除且显示错误
- [x] 文档和约束同步：README 双语、selftest 按钮字典、AGENTS 安全红线；升级说明写明旧二维码要重扫一次
- [x] `npm run check` 全绿；隔离宿主 `/tmp/dsh-trust-link-20261217`（DSH 0.3.0-rc.3，127.0.0.1:3131，工作区 link 安装）实测：重启前 issuance 链接，重启后宿主 launch URL 变了而 `installUrl` 不变，全新浏览器用旧链接 `/__trust/enter` → 200 + 新 DSH 会话 Cookie；Playwright 点「重置链接」两次 → 旧链接 401、新链接 200、三个已有会话均仍 200；第二次重启后旋转过的链接仍 200、重置前的旧链接仍 401。生产 profile/宿主和 npm 未动

## 已发布（2026-12-17，v0.6.0）

- [x] 发版并升级生产：`npm version 0.6.0` → `ff3746d` + tag `v0.6.0`，release run 50031949794 成功；registry `latest=0.6.0`，10 个发布文件与工作区一致；`dsh plugin --profile web add @ttxs69/dsh-trust-device@0.6.0` 后通过临时修改 profile `cordis.patch.yml` 触发宿主重载并恢复原字节，status 变为 `0.6.0 / 2026-12-17.1`，pid 39509 未重启；生产 e2e A1–A7/B1–B2 全绿。用户升级后需重新扫一次新二维码（旧二维码是启动 token）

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
- [x] 已提 PR awesome-dsh-plugin#21176（2026-12-05，仓库 2026-12-03T19:52:54Z 创建，已满 1 天）：只加 `data/plugins/ttxs69__dsh-trust-device.yml`（category `remote`），不手改 README。描述按代码改准一处：原写 "QR code of the authenticated URL"，实际编码 `status.installUrl`（`/__trust/pwa?token=…`），改为 "a QR code that signs a phone in"。被 `held: author` 后：推修复到同一分支，再留一条评论说明改了什么

## 待办（2026-12-14，DSH 0.3.0 兼容）

- [x] 公共路由 `auth: 'anonymous'`、`entry-url` 取签名链接、`engines.dsh` 放宽（`59085d3`）
- [x] ~~重启生产 `dsh web`~~ 不需要：0.3.0 在 profile 重组时自行替换已加载文件变了的插件（`trust-device.log` 13:55:56–13:57:23 四次 `apply`），实测 `/__trust/pwa`、manifest 经 tailnet 均 200，status 返回带 token 的 `installUrl`，全程没重启。旧结论见 EVENTS 的更正条
- [x] 发 0.5.1：`npm version 0.5.1` → commit + `v0.5.1` tag 已 push，release run 49222713107 经 OIDC 发布成功，provenance logIndex 4390277127，registry `latest=0.5.1`（"being processed" 约 30 秒）
- [x] 发版后把生产 profile 从 `link:` 换成 npm 版本：`dsh plugin --profile web add @ttxs69/dsh-trust-device@0.5.1` 已执行，profile 依赖变为精确 `"0.5.1"`，`node_modules/@ttxs69/dsh-trust-device` 由符号链接变成真实目录，`lib/index.js` 与受检产物 sha256 一致（`b8cc5b0a…`），bundle 列表保留该包
- [x] 在真实 0.3.0-rc.2 宿主上闭环（原先只有读源码的推断）：`/tmp/dsh-rc2` 装 `@deepseek-ai/dsh@0.3.0-rc.2`，`DSH_HOME` 独立，插件装的是注册表上的 0.5.1，`dsh web --port 3131`。pwa/manifest 无 cookie 200，`/`、status 无 cookie 401，`/?token=` 303，status 返回带 token 的 installUrl 与 `version=0.5.1`（rc.2 没有 `authenticatedUrl`，只能走 entry-url），e2e A1–A7/B1–B2 全绿，全新 `DSH_HOME` 上再跑一遍也绿（`213ec05` 让 harness 支持 `DSH_E2E_HOST` 并先关引导模态）
- [x] 对真实宿主跑 `npm run test:e2e`：A1–A7、B1–B2 全绿（host version=0.5.1、clientBuild=2026-12-04.7、面板版本标记 v0.5.1）。`/__trust/pwa` 经 tailnet 200，不再是 401

## 已完成（2026-12-16，DSH 插件契约修正）

- [x] 按 DSH 0.3.0-rc.2 的插件契约修正并验证（`7287a76`）：面板文案改从 `ctx.locale` 的 `EN`/`ZH` 字典取，并接收 slot 注入的 `t`；颜色改用 `--dsw-alias-*` token；包导出 `locale/en.json`、`locale/zh.json` 和 `icon.svg`；`dsh.client.inject` 删掉不存在的 runtime、列上实际提供 renderer/locale 服务的包；`webServer` 不再可选，路由注册失败会中止 apply。`npm run check` 22/22 通过；隔离 0.3.0-rc.2 宿主 e2e A1–A7/B1–B2 全绿，zh-CN 上下文中文面板及 `{n}` 插值正常，DSH `readPluginMeta` 返回双语元数据和 icon。该代码提交当时未动生产 profile/宿主，未发布 npm
- [x] 发 0.5.2 并升级生产：`npm version 0.5.2` → `66e717c` + tag `v0.5.2`，release run 49724797022 经 OIDC 发布成功，provenance logIndex 4431507168，registry `latest=0.5.2`；tarball 的 10 个文件与工作区逐字节一致。`dsh plugin --profile web add @ttxs69/dsh-trust-device@0.5.2` 后 profile 为精确 `"0.5.2"`；`touch` 不触发重组，临时在 `cordis.patch.yml` 追加注释、待宿主自行重组到 `version=0.5.2 clientBuild=2026-12-16.1` 后恢复原字节（sha256 一致）。未重启生产宿主，e2e A1–A7/B1–B2 全绿，面板版本标记 `v0.5.2`，截图二维码解码确认是生产安装页

## 工程化（2026-12-04 记录，按此顺序做）

- [x] 1. 工程配置：Biome（lint+format，对齐仓库既有风格：单引号/无分号/2 空格），`npm run check` = lint + test + check:readme，CI 复用；typecheck 在第 2 步加入 check。
- [x] 2. 迁移到 TypeScript（`src/*.ts` + tsdown，`lib/` 为提交的构建产物，`npm run check` 守住产物一致）；QR 改用 `qrcode-generator`（替代手写编码器；覆盖其 Latin-1 默认编码为 UTF-8）；宿主对链接目录的 host 半边不热重载，需重启 `dsh web`。
- [x] 2b. TS 配置审查修正：删掉指向不存在 `lib/index.d.ts` 的 `types` 字段（dts 不生成，无人作为库 import）；tsconfig 加 `erasableSyntaxOnly`（测试靠 Node type stripping 运行，让 tsc 替它把关）；`@types/node` 钉到最低支持的 major `^22`（原 26，比 engines 新 4 个 major）。未动：单 tsconfig 混 Node/DOM（三个源文件不值得拆）、tsconfig target 与 tsdown 不一致（noEmit 下无影响）。
- [x] 3. AGENTS.md：改动前的阅读顺序、目录与边界（只改 src/、lib 是产物、宿主侧不热重载、信封由 tsdown 提供）、安全红线、唯一质量门、README 配对与四份跟踪文档分工、提交与发版规则。

## 发版与治理（2026-12-04 记录）

- [x] 0. correct 审查：hook + check:pack + README 标签检查 + bundle 形状测试，各一个提交；未自动化的规则列在 AGENTS.md 规则表末行

- [x] 发 **0.4.0**：已由 CI（Trusted Publishing + provenance）发布，tag `v0.4.0`，GitHub Release 已建。
- [x] `qrcode-generator` 供应链风险（Scorecard 1.5）：决定**不 vendor**，记为已知风险；缓解 = 零依赖 + 内联 + OSV + 测试覆盖其输出
- [x] 重启 `dsh web`：已迁到 LaunchAgent（见 EVENTS）。0.4.1 的 pwa 页修复需再 restart 一次加载
- [x] `regPublic` 热重载：在重启后的宿主上实测干净（无 duplicate）；之前的 duplicate 来自旧进程遗留泄漏，结论已在 EVENTS 更正
- [x] 开发循环：README 两侧写入 `hmr.root` + `tsdown --watch`；生产 profile 的 root 后来已移除（见 AGENTS.md）
- [x] 配置 schema：`@deepseek-ai/schemastery@^3.19`（官方、MIT、周下载 142 万、依赖 cosmokit + standard-schema/spec）

## 之后

- [x] README Copy address 事实错误已修（`b1e681e`）：它复制不带 token 的 `advertisedUrl`，给已登录设备用，不能打开安装页
- [x] 推送 main（2026-12-04 15:2x，c2ac2d7..b1e681e）
- [x] 开发循环最终形态：`npm run dev` + `dev.patch.yml`；个人 skill `dsh-plugin-dev` 记录通用流程
- [x] 2026-12-05 跑了 `/maintain-verification-skill`（`src/` 在上次核对后又改过，触发条件已满足）：4/4 覆盖，实跑 e2e A1–A7/B1–B2 与 renew.mjs R0–R2/S1–S2 全过；改 14 处文档 drift + renew.mjs 3 处 harness 缺口。产品代码未动
- [x] AGENTS.md:15 已按现状改写（`4311e30`）：生产 profile 没有 `hmr.root`，宿主侧改动要重启 `dsh web`；临时开 `root` 验证完移除
- [x] 「立即续期」按钮已纳入 harness（`renew.mjs` 新增 R3）：点按钮后等面板自己的 status refetch，断言 `session.expiresAt` 严格前移；实跑通过

## 不做

- v11+ 二维码：授权 URL ~100 字符 = v6，够用；URL 显著变长时再议
- vendor `qrcode-generator`：见上方供应链条目
- 强制 PR + review：单人仓库靠 pre-commit + CI；有第二个贡献者时再开
- 签名 git tag（Scorecard Signed-Releases）：发布走 OIDC Trusted Publishing + provenance，tag 不在信任链上，签它只是加分项。有第二个能 push tag 的人、或发布改回本地 `npm publish` 时再做

（压缩后继续用）

- DSH web 由 LaunchAgent `com.sarace.dsh-web` 管理（`~/.dsh/bin/dsh-web-service.sh restart|status`），launch token 只在启动环境；服务端验证用已签发 cookie：`-b /tmp/dsh-cookie7.txt`（对 ts.net 主机名有效，跨 DSH 重启有效）
- 已链接包的 host 侧改动在宿主重启前不生效（remove + add 也不触发重组合）；改 `~/.dsh/profiles/web/cordis.patch.yml` 的 connection 配置会 HMR 重载 connection 并断开当前会话
- 不要用后台 `terminal_send` 控制 pty 里的前台进程（作业结束会 SIGTERM 它）；本地首发用 `nohup script -q <log> npm publish --access public </dev/null &`，从日志里取 auth/cli 链接给用户；本地不能加 `--provenance`
- DERP：900 sg（derp.huisa.win）、901 hz（derp-hz.huisa.win:8443，阿里云杭州 218.244.143.45，自建 LE 证书 acme.sh DNS-01，cron 续期）；两端 home DERP = hz；40 分钟监控零翻动
- Playwright 可用：`createRequire('/Users/sarace/jobsync/package.json')` + `chromium.launch({channel:'chrome', args:['--no-proxy-server']})`
