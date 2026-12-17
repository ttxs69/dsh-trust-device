# PROGRESS

已完成的工作，按时间倒序。每条带 commit，细节看 commit 本身；待办看 [TODO.md](TODO.md)，功能清单看 [FEATURES.md](FEATURES.md)，带日期的事件看 [EVENTS.md](EVENTS.md)。

## 2026-12-17

- **发布 0.6.0 并把生产升级到持久链接版**（`ff3746d`，tag `v0.6.0`）：`npm version 0.6.0` 后 `npm run check` 全绿，push main 与 tag；release run 50031949794 成功，经 OIDC Trusted Publishing 发布，provenance logIndex 4447778911，registry `latest=0.6.0`、`gitHead=ff3746d`。npm tarball 的 10 个文件与工作区 `cmp` 无一不同。生产执行 `dsh plugin --profile web add @ttxs69/dsh-trust-device@0.6.0`；宿主先保持 0.5.2，备份 profile 配置并临时追加注释触发重组后变为 `version=0.6.0 clientBuild=2026-12-17.1`，恢复原配置后 sha256 仍为 `f7566687…`。pid 39509 全程未重启。生产 e2e A1–A7/B1–B2 全绿，A7 面板版本 `v0.6.0`；doctor 全 ok，status 返回 `rotatePath` 且 `installUrl` 是 `/__trust/pwa?link=`（43 字符，无 token）；生产宿主继续在 127.0.0.1:3080 服务。
- **扫码链接跨 DSH 重启**（`dca1752`）：根因是旧二维码里放的是 DSH 当次启动签发的 launch token，重启即换；DSH 自己的会话 Cookie 本来靠持久密钥跨重启有效。改为插件只在 DSH credentials 里保存随机 256 位签名密钥（grant `dsh-trust-device/link`），HMAC-SHA256 派生 43 字符公开链接；`/__trust/enter` 校验后 302 到宿主当前签名 URL，由 DSH 自己发会话 Cookie。`status.installUrl`、二维码、manifest、复制按钮都改用持久链接；面板「更多」可两次点击重置链接，旧链接立刻 401、已登录会话不受影响。旧版二维码/剪贴板里的 `?token=` 不再自动兑换，升级后重扫一次。`npm run check` 全绿（30 tests，README 配对、pack、lib 产物一致）；隔离宿主 DSH 0.3.0-rc.3 两次重启验证持久链接、UI 轮换和旧会话均符合预期，生产 profile/宿主与 npm 未动。

## 2026-12-16

- **发布 0.5.2 并把生产升级到注册表产物**（`66e717c`，tag `v0.5.2`）：release workflow run 49724797022 经 OIDC Trusted Publishing 发布，provenance logIndex 4431507168，registry `latest=0.5.2`；tarball 的 10 个文件（两个 lib、cordis patch、双语 locale、icon、双 README、LICENSE、package.json）都与工作区逐字节一致。生产执行 `dsh plugin --profile web add @ttxs69/dsh-trust-device@0.5.2`，profile 精确钉在 `0.5.2`；`touch cordis.patch.yml` 不会让 HMR 重组（内容字符串未变），临时追加注释使宿主自行把已换文件的插件替换到 0.5.2、随即恢复原字节（sha256 一致），全程未重启。13:20:13 起状态为 `version=0.5.2 clientBuild=2026-12-16.1`，生产宿主 e2e A1–A7/B1–B2 全绿，面板显示 `dsh-trust-device v0.5.2`。
- **按 DSH 插件契约修正 0.5.1 源码**（`7287a76`，未发版）：面板改走 `ctx.effect` 注册的 `ctx.locale` 字典并把稳定 `t` 传入 slot；颜色从宿主侧栏 DOM 取样改为 `--dsw-alias-*` token；补齐 `locale/en.json`、`locale/zh.json`、`icon.svg` 的 exports/files；`dsh.client.inject` 改为实际提供渲染、locale、布局和侧栏的四个包；`webServer` 改必需，路由注册异常不再吞掉。`check-readme` 改读 `EN`/`ZH`，新增 `test/plugin.test.ts` 与 apply/bundle 断言。`npm run check` 通过（22 tests）；在独立 `DSH_HOME=/tmp/dsh-trust-correctness-20261216` 的 0.3.0-rc.2 宿主上 e2e A1–A7/B1–B2 全绿，zh-CN 浏览器上下文渲染中文面板与插值，DSH `readPluginMeta` 返回双语标题/说明及 icon。未触碰生产 profile、生产宿主或 npm 发布。

## 2026-12-14

- **在真实 0.3.0-rc.2 宿主上验证 0.5.1**（`213ec05`，配套 `9f742c8`）：隔离环境 `/tmp/dsh-rc2`（`npm i @deepseek-ai/dsh@0.3.0-rc.2`，`DSH_HOME` 独立，装注册表产物，`dsh web --port 3131`）上把此前只有源码推断的结论跑成了实测：`/__trust/pwa` 与 manifest 无 cookie 均 200、`/` 与 `/api/__trust/status` 无 cookie 401、`/?token=…` 303、带 cookie 的 `/` 200；status 给出带 token 的 `url`/`installUrl`、`version=0.5.1`、`clientBuild=2026-12-04.7`；renew 302 回带 token URL；rc.2 上没有 `authenticatedUrl`，所以链接只可能来自 `webserver/entry-url`。e2e 增加 `DSH_E2E_HOST`（cookie domain 跟 hostname 走）与 `dismissGates()`（全新 profile 的 Preview Notice / Get started 两个模态会吞点击，且 Get started 只挡中间、不挡左下角侧栏，所以必须无条件先清），A1–A7/B1–B2 在 rc.2、全新 `DSH_HOME`、生产宿主上各跑一遍全绿。顺带修掉 `renew.mjs` 的 `useLiteralKeys`——它让 `98e6b41` 之后的 HEAD 一直是红的。
- **发布 0.5.1 并把生产 profile 从 `link:` 换成 npm 安装**（`84bbfa9`，tag `v0.5.1`）：仓库侧 `engines.dsh` 已放宽到 `>=0.2.0 <0.4.0`，但 npm 上的 0.5.0 仍写 `<0.3.0`，0.3.0 用户会被 `dsh plugin add` 拒绝，因此必须发版。CI（release run 49222713107）跑完 check 后经 OIDC 发布，provenance logIndex 4390277127；registry 先报 "being processed"，约 30 秒后 `latest=0.5.1`。随后 `dsh plugin --profile web add @ttxs69/dsh-trust-device@0.5.1`：profile 依赖写成精确 `"0.5.1"`，`node_modules/@ttxs69/dsh-trust-device` 从符号链接变成真实目录，下载的 `lib/index.js` 与本地受检产物 sha256 同为 `b8cc5b0a5bda70645fe63bd942c919083e742c71a75e01ad4a18bb6818bab9e7`，bundle 列表保持该包。宿主侧**不需要重启**：安装后宿主自行重组并重放插件（`~/.dsh/logs/trust-device.log` 在 13:55:56–13:57:23 有四次 `apply start`→`apply done`），实测 `/__trust/pwa` 与 manifest 经 tailnet 均 200、带 cookie 的 `/api/__trust/status` 返回 200 与带 token 的 `installUrl`、`version=0.5.1`。随后对这台没重启的宿主跑 `npm run test:e2e`（cookie 经 tailnet 换取，`DSH_COOKIE_JAR=/tmp/jar2.txt`），A1–A7、B1–B2 全绿，面板自报 `dsh-trust-device v0.5.1`。
- **修复 DSH 0.3.0 升级后公共路由 401 + status/renew 400**（`59085d3`）：0.3.0 新增逐路由鉴权且默认 `required`，`/__trust/pwa` 与 manifest 未声明 `auth` 被 connection 拦成 401；`connection.authenticatedUrl` 同时被移除，`authenticated()` 抛 TypeError 被 webserver 写成 400。两条公开路由加 `auth: 'anonymous'`，`signedEntry()` 改走 `webserver/entry-url` 事件（≤0.2.x 保留 legacy 调用，无 provider 回退 advertised），`engines.dsh` 放宽到 `>=0.2.0 <0.4.0`。`npm run check` 全绿；开发宿主 3099 实测 pwa/manifest 无 cookie 均 200、status 返回带 token 的 `installUrl`、renew 302 到带 token URL。生产宿主需重启 `dsh web` 才生效。

## 2026-12-05

- **renew.mjs 补 R3：点击「立即续期」**（`98e6b41`）：harness 之前只覆盖续期路由和静默触发（都走 `renewNow()`），从没点过「更多 → 立即续期」按钮。R3 读 `expiresAt` → 点按钮 → 等面板自己的 status refetch → 断言 `expiresAt` 严格前移、按钮退出「续期中…」。实跑：2027-03-05T07:08:45.851Z → 2027-03-05T07:08:49.913Z，R0–R3、S1–S2 全绿。
- **跟踪文档纠错 + Dependabot 收口**（`4311e30`）：关掉 Dependabot PR #1（`@types/node` 22 → 26 与 `engines.node >=22` 的钉版本决定冲突，CI 全绿也不该合），`dependabot.yml` 加 major ignore。FEATURES.md 删掉重复的「AGENTS.md 规范 | 计划」行，5 处 `lib/index.mjs` 改指 `src/index.ts`，续期两行的验证列从 e2e 改为 `renew.mjs`。AGENTS.md:15 按实测改写（生产 profile 无 `hmr.root`）。决策与发现记入 EVENTS。
- **验证 skill 维护**（`e2c534f`）：`/maintain-verification-skill` 全流程——每个 feature 文件一个只读 source reader，再对运行中的宿主实跑 `test:e2e`（A1–A7、B1–B2）和 `renew.mjs`（R0–R2、S1–S2），全绿。修 14 处文档 drift：doctor 脚本在仓库根不在 skill 目录、QR 编码的是 `installUrl`、`renewAfterElapsedDays` 的 Config 校验范围、`src/` 行号、安装页选择器写法、pwa 页在生产 profile 无 `hmr.root` 下的热重载现状。修 `renew.mjs` 3 处 harness 缺口：`expiresAt` 改严格 `>`；老化天数改为 `renewAfterElapsedDays + 1`（原来写死 3 天，配置大于 3 必失败）；S1 页面侧把 `issuedAt` 置为 now 并断言 0 次调用。产品代码未动。
- **awesome-dsh-plugin 收录**（PR #21176）：只加 `data/plugins/ttxs69__dsh-trust-device.yml`；描述按代码改准（QR 编码的是带 token 的安装链接，不是裸授权 URL）。

## 2026-12-04

- **定位收敛：极简、Tailscale-first 的扫码登录，不做设备管理**（`934df04`、`029fa06`、`2cab0e7`）。起因：立项前没查生态，mydsh.dev 上同赛道已有 dsh-mobile（配对 + 设备管理 + 推送）、dsh-pocket、ds-harness-remote 等千星级项目。读了 7 个「可撤销设备」插件的源码后确认：可撤销 = 自建鉴权层 + 独立端口 + 回环代理，等于重写一个网关类插件；本插件的信任边界在网络层，丢设备去 Tailscale 后台移除更彻底。README/README.zh 全局重写（12 个 H2，新增「为什么是极简」），FEATURES/TODO 同步，AGENTS.md 加「动手前先查同类」规则。顺带决定不签名 git tag（发布走 OIDC，tag 不在信任链上）。
- **发布 0.5.0**（`2755fec`，tag `v0.5.0`）：`renewAfterElapsedDays` 改由 `@deepseek-ai/schemastery` 的 `Config` 校验（限 0.25–365，非法值加载即失败），首个运行时依赖；文档记录宿主 HMR 的实际行为（模块会重载，public exact 路由不会）。
- **发布 0.4.2**（`bae5112`）：浏览器 bundle 一直注册在错误的 graph row id 下（用了目录名而非 npm 包名），改名后从未真正生效；改为按包名注册。
- **发布 0.4.1**（`373cf8b`）：PWA 安装页内联脚本因英文文案里未转义的单引号整体语法错误，页面不动；自 i18n 提交起就坏了，是宿主一直跑着旧页面掩盖了问题。修掉并在测试里解析内联脚本。两个 0.4.x bug 都在切到 LaunchAgent 真正重启宿主后一小时内暴露，教训见 EVENTS。
- **开发循环定稿**（`8c77cc6`）：`npm run dev` = 独立 profile + `dev.patch.yml` + tsdown watch；生产 profile 不带 `hmr.root`。通用流程写进个人 skill `dsh-plugin-dev`。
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
