# AGENTS.md

`@ttxs69/dsh-trust-device`：DSH 网页版插件，一个面板 + 一次扫码让手机登录，Cookie 滑动续期，iOS 主屏幕 App 可自行登录。面向用户的事实以 [README.md](README.md) / [README.zh.md](README.zh.md) 为准；本文件只写在这个仓库里工作时要遵守的规则。

## 做任何改动前

1. 读 [FEATURES.md](FEATURES.md) 找到要改的功能行，确认它现在由哪段代码、哪个测试负责。
2. 看一眼 [TODO.md](TODO.md) 里是否已有相关待办或前置结论；有就沿用，不重新推导。
3. **新插件或新功能立项前，先在同一分类找 ≥3 个同类**：awesome-dsh-plugin 对应分类的条目、GitHub `dsh-plugin` topic、mydsh.dev 目录（看 `stargazers_count`，按 star 排名读头部，不要只看搜索命中的前几条）。读它们 README 的「安全 / 架构」节，在 TODO 里写下「我们和它们的差异」；差异写不出来就不做。本仓库就是没做这一步的例子：2026-12-04 才发现 dsh-mobile / ds-harness-remote / dsh-pocket 已覆盖全部功能且有设备撤销。

## 目录与边界

- `src/index.ts` 宿主半边；`src/link.ts` 持久链接的密钥与校验；`src/client.ts` 浏览器半边；`src/pwa-page.ts` 公开安装页。**只改 `src/`**。`lib/` 是 tsdown 的构建产物，随源码一起提交，`npm run check` 会拒绝不一致的产物。
- 宿主侧改动的验证方式：`npm run dev`（独立 `dev` profile，3099 端口，直接跑 `src/index.ts`，编辑即重载，不碰生产 profile）。生产 profile 的 `cordis.patch.yml` **不要**开 `hmr.root`：那会让每次 `npm run check` 的 build 都热替换生产宿主里的插件。
- 背景（宿主半边热重载，2026-12-14 按 0.3.0 实测改写）：`root` 只管**源码**监视，默认 `[]`。0.3.0 的 hmr 另有一条路径：profile 重组时替换「已加载文件在磁盘上变了」的插件，覆盖 profile `node_modules` 里的安装包和链接包的目标（`@deepseek-ai/dsh-hmr/README.md` 的 Use this package 一节写明）。2026-12-14 实测：`dsh plugin --profile web add @ttxs69/dsh-trust-device@0.5.1` 把 `link:` 换成 npm 包后，宿主在 `~/.dsh/logs/trust-device.log` 里自行 `apply start`→`apply done` 四次（13:55:56–13:57:23），`/__trust/pwa` 从 401 变 200、`/api/__trust/status` 返回 `installUrl`，**全程没有重启**。所以「宿主侧改动必须重启 `dsh web`」只在 0.2.x 成立（当年重启后才有变化，也没测过重组路径）。0.3.0 下的判定方法是看行为与日志：`~/.dsh/logs/trust-device.log` 有没有新的 `apply`、路由状态码有没有变，而不是看配置里有没有 `hmr`。仍不要开 `hmr.root`：`root` 指向仓库时，每次 `npm run check` 的 build 都会热替换生产插件。生产进程加载 `link:` 路径时同理，仓库任何一次 build 都会进生产宿主——这就是 2026-12-14 换 npm 安装的原因。不要在运行中的宿主上做 remove+add 当重载（会有卸载窗口，且没必要）。曾在运行了一天的旧进程里看到 duplicate exact route，那是旧实例遗留的泄漏，不是 `_reload` 顺序问题。改 `src/client.ts` 刷新页面即可（`dsh-client-hmr` 监视 `lib/client.js` 原地替换；开发时跑 `npx tsdown --watch`）。
- `src/client.ts` 不要再包 `window.__ModuleLoader__.load(...)`——信封由 `tsdown.config.ts` 的 banner/footer 提供，手写一层会让正文被 tree-shake 掉。文件用普通 ESM import/export，`react` 由宿主提供，其余依赖会被内联。
- 宿主 API 只在 `src/index.ts` / `src/client.ts` 里用结构化类型声明，不新增对 `@deepseek-ai/*` 包的运行时依赖。

## 安全红线

- DSH 的启动 token 只来自宿主给的签名链接——0.2.x 的 `ctx.connection.authenticatedUrl()`，0.3.0 起改成 `ctx.emit(ctx.webServer, 'webserver/entry-url', base, entries)` 收集到的 `entry.url`（见 `signedEntry()`）。两条都不许自己拼 DSH 启动 token、不许落盘；二维码、manifest 和链接里只能是插件自己的持久链接 token。
- 插件只在 DSH 凭据存储里持久化自己随机生成的 256 位链接签名密钥（grant 记录 `dsh-trust-device/link`，见 `src/link.ts`）；不保存派生出的链接 token、不碰 DSH 的会话签名密钥或 Cookie。`/__trust/enter` 校验链接后才重定向到宿主当前的签名 URL，由 DSH 自己签发会话 Cookie。
- 所有路由注册必须经 `ctx.effect`，否则 remove 后路由泄漏，下一次安装报 duplicate route 且鉴权路由 404。
- `/__trust/pwa`、manifest 和 `/__trust/enter` 是公开路由：HTML 里不得嵌入链接或启动 token；manifest 只回显请求方 query 里匹配 `LINK_TOKEN_RE` 的链接 token；`enter` 只接受合法链接，无效返回 401。
- 二维码等于持久登录凭证：任何进入 git 的截图/fixture 只能含示例地址。生成截图前用 jsQR 解码核对。
- 测试里不使用真实 cookie、真实 token；e2e 从 `DSH_COOKIE_JAR` 读，不要把它写进仓库。

## 质量门（唯一入口）

```sh
npm run check        # Biome lint/format → tsc --noEmit → build → unit tests → README 配对 → lib 产物一致
npm run test:e2e     # 针对真实 dsh web；需要 DSH_COOKIE_JAR 和 Chrome；DSH_E2E_HOST 可换成别的宿主
```

- `DSH_E2E_HOST`（默认 tailnet 入口）让同一套断言也能跑在隔离宿主上，例如给新 DSH 版本开一个 `DSH_HOME=/tmp/xxx` 的临时 profile：`dsh plugin --profile web add …` + `DSH_E2E_HOST=http://127.0.0.1:3131 DSH_COOKIE_JAR=/tmp/jar-xxx.txt npm run test:e2e`。cookie 必须在同一 origin 上换。脚本会先按 `[role=dialog]` 关掉全新 profile 的 Preview Notice / Get started 两个引导模态，否则它们的 mask 会吞掉所有点击。
- `git commit` 会经 `.githooks/pre-commit` 自动跑 `npm run check`（`npm install` 的 `prepare` 脚本设置 `core.hooksPath`；clone 后先跑一次 `npm install`）。失败就修、重新 `git add`、再提交；不要用 `--no-verify` 绕过，CI 跑的是同一条命令。
- 改了行为就改测试：`test/apply.test.ts`（宿主，假 ctx）、`test/link.test.ts`（持久链接）、`test/qr.test.ts`（编码器）、`test/e2e.mjs`（真实宿主）。修 bug 先补能复现的测试。
- 改二维码相关逻辑时保留“v1–v10 满容量可被 jsQR 解码”和“多字节 UTF-8”两条测试，它们防的是 `qrcode-generator` 默认 Latin-1 编码这类回归。

## 文档配对（改一侧必须改另一侧）

- `README.md`（英文）与 `README.zh.md`（中文）结构一一对应：代码块逐字相同（`#` 注释可译），H2 数量相同，H1 下都有语言切换行。`npm run check:readme` 会拦。英文版里的 UI 文案用英文界面标签、中文放括号。
- 英文 README 里的界面按钮名以 `src/client.ts` 的 `EN` / `ZH` 字典为准，不要凭记忆写。
- 四份跟踪文档分工：[TODO.md](TODO.md) 待办（按序、带前置结论）；[PROGRESS.md](PROGRESS.md) 已完成（倒序、带 commit）；[FEATURES.md](FEATURES.md) 功能清单（状态 / 实现 / 验证）；[EVENTS.md](EVENTS.md) 带日期的事件与决策（只追加）。每个有实质改动的提交至少更新其中一份：加功能改 FEATURES，做决策或踩坑写 EVENTS，完成待办同时改 TODO 和 PROGRESS。

## 提交与发版

- Conventional Commits 英文标题（`feat:` / `fix:` / `docs:` / `build:` / `ci:`），正文可中文。
- 发版只走 tag：`npm version x.y.z` → push commit 和 `vx.y.z` → `release.yml` 用 OIDC Trusted Publishing 发布。不要手动 `npm publish`。改了客户端代码时同步升 `CLIENT_BUILD`，旧 bundle 靠它自愈刷新。
- 新增依赖前查清它是不是同名占位包（`qrcodegen` 就不是 Nayuki 的），优先零依赖、官方维护、自带类型的包。
## 规则与执行者

能由命令拦住的规则不靠记忆。下表每条规则对应唯一执行者；规则已在这里却没有执行者，就是一次重复，按"架构 > 类型/lint > 测试 > 文档"补上。

| 规则                                                                                                                         | 执行者                                                    |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 提交前质量门退出 0（lint/format/typecheck/build/test/README/产物）                                                           | `.githooks/pre-commit` → `npm run check`；CI 同一条命令   |
| `lib/` 与 `src/` 一致                                                                                                        | `npm run verify:artifacts`（在 check 内）                 |
| `package.json` 指向的路径都存在                                                                                              | `npm run check:pack`                                      |
| README 中英配对：代码块、H2、切换行、按钮标签与 `EN` / `ZH` 一致                                                             | `npm run check:readme`                                    |
| 客户端 bundle 只有一个模块加载器信封、只有 react 外置、正文未被 tree-shake                                                   | `test/bundle.test.ts`                                     |
| QR UTF-8 编码、v1–v10 可解码                                                                                                 | `test/qr.test.ts`                                         |
| 路由经 `ctx.effect` 注册、manifest 只回显合法链接 token、PWA 页不内嵌秘密、链接跨重启稳定                                    | `test/apply.test.ts`、`test/link.test.ts`、`test/e2e.mjs` |
| 不杀用户的 `dsh web`；截图不含真 token；发版只走 tag；新增依赖先查占位包；跟踪文档每提交至少一份；**立项前查同类并写下差异** | 无自动执行，靠判断。出现第二次就补执行者                  |
