# EVENTS

带日期的事件日志：发布、故障、外部事件、关键决策。只追加，不改写。

## 2026-12-14

- **故障 · DSH 0.3.0 升级后手机登录链路全断**。现象：手机（iPhone，Tailscale）打开 `https://saraceds-macbook-pro.tail3aa741.ts.net/` 显示 DSH「Connect to this Host」，扫码进入的安装页 `/__trust/pwa` 与 manifest 都返回 401 `unauthorized`（12 字节 body，由宿主 connection 拦截，不是本插件写的）。面板里 `/api/__trust/status` 改返回 400 空 body。
- **根因一 · 未声明 auth 的路由默认 `required`**。`dsh-host-webserver@0.3.0-rc.1` 新增逐路由鉴权：`authPolicy(auth, request) { return typeof auth === "function" ? auth(request) : auth ?? "required" }`（`lib/index.js:653-655`，authorize 在 `:656-677`）。0.2.2-rc.5 的同一文件里 grep 不到 `auth`（`register(route)` 原样存表，不校验字段），因此旧版公共精确路由不经鉴权，`regPublic` 一直没写 `auth`。修复：`ExactRoute` 加 `auth?: 'anonymous' | 'required' | 'deny'`，两条公开路由（`/__trust/pwa`、`/__trust/manifest.webmanifest`）写 `auth: 'anonymous'`；0.2.x 忽略该字段（实测 0.2.2 的 `register` 不做 schema 校验），上下游都能跑。
- **根因二 · `connection.authenticatedUrl` 在 0.3.0 被移除**（整个 `dsh-client-connection` 里 grep 无命中；0.2.2 的 `lib/index.js:812` 有）。`authenticated()` 调它抛 TypeError，被 webserver 的 listener catch 接走并 `res.writeHead(400)`（`lib/index.js:519-527`），这就是 status/renew 的 400——diag 先记录、后写 400，看起来像路由有自己的 bug。
- **决策 · 改走 `webserver/entry-url` 事件而不是复制 token 推导逻辑**。0.3.0 的替代通道是 `ctx.emit(ctx.webServer, 'webserver/entry-url', base, entries)`（`docs/subsystems/web-server.md:61`；Token 插件 `lib/index.js:1250` 监听并 push `auth.authenticatedUrl(base)`，remote-connection 的 `tokenLoginUrl` 也是这么取的）。新增 `signedEntry()` 从 entries 里挑第一个 `tokenFrom()` 非 null 的 url；找不到就 `advertised()` 兜底。守住了「插件不存不造 token」。开发宿主实测 status 返回带 token 的 `installUrl`/`url`，renew 302 到带 token URL，`/__trust/pwa` 与 manifest 无 cookie 均 200。
- **决策 · 生产宿主装 npm 版本，`link:` 只用于开发**。生产 profile 现在是 `"@ttxs69/dsh-trust-device": "link:/Users/sarace/dev/dsh-trust-device"`（符号链接指向工作区），意味着任何一次 `npm run build` 都会成为生产代码，仓库一挪就断。正确入口是 `dsh plugin --profile web add @ttxs69/dsh-trust-device`：它转发给 profile 目录里的 pnpm，装完由 `reconcile()`（`dsh-plugin-manager/lib/types/operations.js:128`）把声明了 `dsh.bundle` 的新依赖追加进 `dsh.profile.bundles`，安装前还会用 `evaluatePluginCompatibility` 检查 engines 并给出 `allow-version` 修复命令。未发布的修复用 `npm pack` 出 tarball 再 `add file:/abs/x.tgz`（`dsh-usage-state` 在本 profile 就是这么装的）。三种方式都不热重载，装完要重启 `dsh web`。
- **更正 · `engines.dsh` 的 <0.3.0 是错的**。0.3.0-rc.1 属 prerelease 才没被 skip，稳定版 0.3.0 一旦发布，插件会被 `dsh plugin add`/加载直接拒绝。改为 `>=0.2.0 <0.4.0`（两条路径都有测试守着：0.3 走 entry-url，0.2 走 legacy）。

## 2026-12-05

- **决策 · Dependabot 不升 `@types/node` 的 major**。`engines.node` 是 `>=22`，26.x 的类型会让 tsc 放过 Node 22 没有的 API（2026-12-04 已把 `@types/node` 从 26 降到 `^22`）。今天 Dependabot 开了 PR #1（22.20.7 → 26.6.11，CI 全绿），关闭并删分支；`dependabot.yml` 加 `ignore: @types/node / version-update:semver-major`，22.x 内的 patch 和 minor 照常。
- **发现 · FEATURES.md 与现状脱节**（查 todo 时发现）：一行重复的「AGENTS.md 规范 | 计划」；5 行实现列写 `lib/index.mjs`（TS 迁移后产物是 `lib/index.js`，该文件不存在）；滑动续期和「剩余天数 + 立即续期」两行的验证列写「e2e」，但 `test/e2e.mjs` 没有任何 renew 步骤，真实 harness 是 `renew.mjs`。另外「立即续期」按钮从未被任何 harness 点击过（`renew.mjs` 只走路由和静默路径，两者共用 `renewNow()`）。实现列改为指向 `src/index.ts` 而不是构建产物，免得下次构建改名再烂。
- **更正 · 生产 profile 没有 `hmr.root`**。AGENTS.md:15 原写「本机 profile patch 已开 `root: [lib]`」，与 :14「生产 profile 不要开」矛盾；`~/.dsh/profiles/web/cordis.patch.yml` 里没有 hmr 配置。:15 改为按现状写：宿主侧改动要重启 `dsh web`，临时开 `root` 验证完移除。

## 2026-12-04

- **决策 · 不签名 git tag**。Scorecard Signed-Releases 防的是「有人以维护者身份 push tag 冒充发布」，但本仓库发布链是 OIDC Trusted Publishing + provenance，tag 不在信任链上，签它只是分数。重开条件：出现第二个能 push tag 的人，或发布改回本地 `npm publish`。
- **决策 · 不做设备管理，插件定位为「Tailscale 用户的极简扫码登录」**。第一性原理：这个插件的信任边界是网络层——能连到 `dsh web` 的只有 tailnet 成员。丢了设备在 Tailscale 后台移除，比插件内撤销更彻底（所有 tailnet 服务一起断），且不需要插件再建一套身份体系。dsh-mobile 等需要自己做设备管理，正因为它们不依赖 Tailscale。7 个竞品源码调研证实：按设备撤销 = 自签凭据 + 开网关端口，是另一个量级，且与 dsh-mobile 正面重叠。README 两侧重写为一致叙事：顶部引语说明前提（已有 Tailscale）和三不做（不开端口/不碰鉴权/零依赖）；新增「为什么是极简」；「什么时候不用它」指向 dsh-mobile 等三个方案；安全模型加「信任边界」段；常见问题加「丢手机怎么踢下线」。删掉开发节里过时的「生产 profile 开 hmr.root」。
- **调研 · 7 个「可撤销设备」插件的鉴权层（读源码）**：dsh-mobile、dsh-device-auth、sorsama/deepseek-harness-relay、JUANWANG/dsh-full-remote、BotonJ/dsh-remote-link、Bernardxu/dsh-mobile-gate、zhu1090093659/dsh-web-ui(remote-web-ui)。**全部**是同一架构，无一例外：① 独立监听端口（自己的 `createServer`），② 自签设备凭据（HMAC cookie / `dsh_dev_` token / `dsh_relay_device`），③ 服务端用 `authenticatedUrl()` 换取并持有 DSH 的浏览器 cookie，④ 以该 cookie 回环代理到 3080，⑤ 撤销 = 删自己的记录。手机上从未出现 DSH cookie。没有一个是「用 DSH 的 cookie 再撤销它」。附带发现：full-remote 的 proxy.ts:313 专门为 `/api/commands/execute` 放宽首字节超时，注明 `/compact` 是长请求——它和我们 Discussion #14903 撞到的是同一面墙，但它有代理层可以缓解，我们没有。
- **调研 · 竞品怎么做撤销（读源码，不是 README）**：dsh-mobile 和 dsh-device-auth 都**不撤销 DSH 的 cookie**——手机上根本没有 DSH cookie。dsh-mobile：独立网关端口（3443/3444）+ 自己的 `AccessController`（自签 token、`devices.json`、session/renew/evict）+ 以本机操作者身份回环代理到 3080；手机凭据是插件签的，所以插件能撤。dsh-device-auth：包装 `authorizeConnect`，自签 `dsh_dev_` token 换成真 launch token。
- **调研 · 同端口为何做不到**：webServer 路由表是公开的（exact → longest-prefix → fallback），`/api` 与 `/connect` 的 prefix 路由由 connection 注册、优先于 fallback，插件无法在它们前面插门；`/` prefix 路由无人占用，但只能管 index/静态资源，管不了 `/api`。`ctx.invocation.peer` 可拿到调用方 PeerScope（公开 `id`/`dispose()`），但 `admit()` 不检查 disposed，断 WS 后立刻重连；`peers` Map 私有。`/connect` 的 v2 cookie 开不了 index 页（`isAuthenticated` 只认 v1）。结论：**按设备撤销要么碰私有字段，要么像 dsh-mobile 一样开自己的网关端口**，没有第三条。
- **调研 · 设备撤销的可行边界**（为「补设备管理」做的源码核查，`dsh-client-connection@0.2.2-rc.5`）：① 宿主有两种 cookie：`/?token=` 签 v1（无设备身份，所有浏览器共享 `browserPeer`）；`/connect?token=&interactions=answer` 签 v2（带 `id` = Peer id，`admit()` 按 id 查 `peers` Map，查不到即 401）。**v2 本身就是设备粒度**，撤销 = 从 Map 删 + dispose Peer。② 我们现在全程用 v1，续期路由 302 到 `/?token=` 会把 v2 覆盖回 v1——要做设备管理，登录和续期都要改走 `/connect`（前端 `redirect:'manual'` 拿 Set-Cookie 再跳 `/`，因为 `/connect` 302 到 `./api/remote.mux`）。③ 插件层**没有 `admit()` 之前的钩子**：`registerInterceptor` 全局唯一且在 admit 之后；`/api` 前缀路由由 connection 注册，不能重复。因此不碰私有字段做不到按设备撤销；唯一路径是 `(connection as any).peers.get(id)?.peer.dispose()`（dsh-device-auth 是包装 `admit`，同样私有）。④ 已建 WebSocket 不会因删 Map 立即断，dispose Peer 才断。
- **决策 · 重复造轮子** 立项前没查生态：mydsh.dev 目录 41,876 条里「手机远程访问」已有千星级项目——dsh-Go（37.9k）、ds-harness-remote（4.2k）、dsh-pocket（3.2k）、dsh-mobile（1.1k，日更）。dsh-mobile 覆盖本插件全部功能（扫码配对、iOS PWA、Web Push），且**支持按设备撤销**（本插件做不到，因为不碰 DSH 鉴权）。本插件唯一差异是零依赖/零遥测/零基础设施，前提是用户已有 Tailscale——这是取舍不是优势。三次失误：① 从具体痛点（iOS PWA 拿不到 cookie）长出来，没停下问「别人解过没有」；② 调研时读错字段（`stars` 应为 `stargazers_count`），所有数字显示 0，以为赛道全是长尾，读了 4 个 0–3 star 的 README 就下结论；③ 准备提 awesome-dsh-plugin 时没看同分类邻居。根因：把「最小、不碰内部」当默认美德，没当成取舍去问代价（排除了撤销、排除了无 Tailscale 用户）。修正：AGENTS.md「做任何改动前」加第 3 条（立项前同分类找 ≥3 同类并写下差异）；个人 skill `dsh-plugin-dev` 加第 0 节。本插件去留待定（归档 / 重定位 / 补撤销）。
- **决策** 开发循环定为独立 profile：`npm run dev` = `dsh --patch dev.patch.yml --profile dev --from-default-profile web --port 3099 --no-open`，overlay 以绝对路径直接 import `src/index.ts`（Node type stripping），`hmr.root` 指向 `src/`。实测：22 秒内就位，touch 即重载，面板入口正常，与生产实例并存。坑：`--patch` 必须在 `--profile` 前；profile 不存在要先 `--from-default-profile`。生产 profile 的 root 已移除（每次 `npm run check` 都会热替换生产插件，得不偿失）。
- **更正** 之前把"duplicate exact route"归因于 `Fiber._reload` 先执行新 apply 再卸载旧 effect——**错**。在重启后的干净宿主上开 `hmr.root` 重建两次：fetch 路由与公开精确路由全部重新注册，served 页面与 `PWA_HTML` 一致。旧进程里的 duplicate 是它一天 87 次 apply（含 `ctx.effect` 之前的代码路径）遗留的泄漏。
- **决策** 引入 `@deepseek-ai/schemastery`（首个运行时依赖）定义 `Config`：`renewAfterElapsedDays` 限 0.25–365、默认 1，非法值加载即失败。供应链核查：官方 scope、MIT、周下载 142 万、两个小依赖。行为变化（原先静默回退 1）→ 发 0.5.0。
- **故障** 浏览器半边在 scoped 包名下从未正确注册：`dsh-client-modules` 用 **npm 包名**作 graph row id（`@ttxs69/dsh-trust-device`），我们的 bundle 却以 `id: "dsh-trust-device"` 调 `__ModuleLoader__.load`。结果 row 永远"未注册"→ 浏览器再拉单资源 URL 执行第二遍 → `duplicate factory registration`，面板入口不出现。改名（`29a6176`）以来一直如此，宿主重启后才在干净状态下复现。修复：tsdown 的 banner id 改为读 `package.json#name`；`test/bundle.test.ts` 断言 id 等于包名。`CLIENT_BUILD` → 2026-12-04.7。发 0.4.2。
- **教训** e2e 的 A4–A7 一直通过是因为宿主缓存的旧页面/旧 graph；切换到 launchd 并真正重启后，两个 0.4.x 的 bug（安装页脚本语法、客户端注册 id）在一个小时内连续暴露。验证必须对着**重启后的真实宿主**。
- **故障** 0.4.0 的安装页内联脚本有语法错误（英文文案 `Safari's` 未转义的单引号），页面完全不动：不兑换 token、不显示"已登录"。自 i18n 提交（`b0f9154`）起就坏了，但宿主一直跑着 i18n 之前的旧页面，e2e 全程对着旧 HTML 通过；LaunchAgent 切换让宿主真正加载 0.4.0 后才暴露。修复：源码双转义使输出为 `\'`；新增 `test/pwa-page.test.ts` 用 `node --check` 解析内联脚本；e2e 选择器兼容中英标记。发 0.4.1。
- **运维** `dsh web` 由 LaunchAgent `com.sarace.dsh-web` 托管（`~/.dsh/bin/dsh-web-switch.sh` 迁移，SIGTERM 20 秒未退出后 SIGKILL；旧 pid 81856 → 新 pid 58222）。重启命令：`~/.dsh/bin/dsh-web-service.sh restart`。
- **决策** 宿主热更新：查 `@deepseek-ai/dsh-hmr` README 与源码，`dsh web` 默认启用 HMR 但 `root: []`（模块监视 opt-in）。实测在 profile patch 开 `root: [lib]` 后 build → 模块热替换成功（status version 0.2.3→0.4.0，不重启）。**但**公开精确路由不会跟进：cordis `Fiber._reload` 先执行新 apply 再卸载旧 effect，`webServer.register` 对重复路径抛错，`regPublic` 吞掉后旧 handler 继续服务旧 HTML（served ≠ PWA_HTML）。涉及 pwa 页/manifest 的改动仍需重启；overlay 已移除。之前"remove+add 不重载"的原因：`dsh plugin` 只改依赖，不触发 profile 重组合。
- **决策** 加 `engines.dsh: ">=0.2.0 <0.3.0"`（publish 文档要求；用 scratch profile `--dump-config` 验证运行时 0.2.2-rc.5 接受该范围）。
- **决策** 用 correct 流程审查 git 历史，把靠"记得做"的规则换成执行者：pre-commit hook 跑 `npm run check`（证据：`48b8762` 格式修补提交、首次 v0.4.0 tag 因格式失败）；`check:pack`（证据：`d4a5241` 的悬空 `types`）；README 按钮标签与 `STRINGS` 配对检查（证据：`18f7cbf` 之后 README.zh.md 仍有三处改写）；`test/bundle.test.ts`（证据：双信封事故 bundle 只剩 `require("react")`）。AGENTS.md 加"规则与执行者"表。
- **修复** `package.json` 的 `types` 指向从未生成的 `lib/index.d.ts`（tsdown `dts: false`），TS 消费者会报找不到声明；删除。同时 tsconfig 加 `erasableSyntaxOnly`、`@types/node` 26→22 对齐 `engines`。
- **发布** `0.4.0` 经 CI（OIDC + provenance）。tag 未签名（ssh 签名 key 登记需 `gh auth refresh -s admin:ssh_signing_key` 的浏览器确认，用户不在电脑旁，留待下次）。
- **事件** 第一次 `v0.4.0` 的 Release 工作流因 Biome 格式错误（TODO.md 表格）失败——提交前没跑 `npm run check`；重打 tag 后通过。
- **决策** 供应链基线对齐 OpenSSF Scorecard：Dependabot、CodeQL、OSV、Scorecard 发布、action 固定 SHA、分支保护（仅禁 force-push/删除，不强制 PR）、SECURITY.md。未做：签名 tag（Signed-Releases）、强制 PR review（Code-Review）、CII 徽章。
- **发现** `google/osv-scanner-action` v2 的子目录是 `osv-scanner-action/`（不是旧的 `scanner/`），固定 SHA 要指向 tag 对象解引用后的 commit。
- **数据** `qrcode-generator` 周下载 ~995 万、零依赖；`qrcode` ~4290 万但依赖 Node 向包；Nayuki 转发包 2.9 万/0.25 万。OpenSSF Scorecard：`qrcode-generator` 1.5（无 CI/无分支保护/无签名发布）。
- **决策** 放弃手写 QR 编码器，改用 `qrcode-generator@2`（官方维护、MIT、零依赖、自带类型）。注意 npm 上的 `qrcodegen` 是同名占位包（0.0.1，非 Nayuki），Nayuki 本体没有官方 npm 包。
- **发现** `qrcode-generator` 默认 `stringToBytes` 为 Latin-1（charCodeAt & 0xff），非 ASCII 会损坏；client 覆盖为 UTF-8。
- **发现** tsdown 的 banner 已提供 `__ModuleLoader__.load` 信封；源文件再手写一层会导致双信封、正文被 tree-shake 掉（bundle 只剩 `require("react")`）。
- **发现** `dsh plugin remove` + `add` 同一 link 路径在运行中的 `dsh web` 里不会重新 apply 宿主侧代码（日志无新的 apply start）；需重启。
- **发布** `0.3.1` 经 CI（OIDC Trusted Publishing + provenance，Sigstore logIndex 4241472940）。`0.3.0` 此前手动发布。
- **事件** npm Trusted Publisher 首次配置缺 `Allow npm publish`，CI 返回 `403 OIDC permission denied`；删除重建后通过。
- **事件** CI 发布先用 Node 22 自带的 npm 10.9.9，不支持 OIDC（`ENEEDAUTH`）；release 工作流改为先装 `npm@11`。
- **决策** 新包首版必须人工 2FA 发布（npm/cli#8544、npm/documentation#1926 仍 open），之后走 CI。
- **决策** 包名改为 scoped `@ttxs69/dsh-trust-device`。
- **决策** 网络层中立：插件不依赖 Tailscale，硬要求只是 HTTPS（PWA/剪贴板/隐私）；浏览器用 http 可行。
- **决策** README 采用 `README.md` + `README.zh.md` 配对 + CI 配对检查（对齐 DSH / awesome-dsh-plugin 约定）。
- **决策** 工程化顺序：工具链 → TypeScript → AGENTS.md；工具链对齐 `dsh-usage-state`（tsconfig/tsdown），lint 用 Biome。
- **故障** 本地 `npm publish` 两次被后台 pty 作业 SIGTERM；改用 `nohup script` + 日志取 auth 链接。含真实 token 的截图一度生成，解码发现后删除，未入库。
- **外部** awesome-dsh-plugin 收录要求仓库满 1 天：本仓库 2026-12-04 03:52（北京时间）创建，最早 12-05 03:52 后提 PR。
