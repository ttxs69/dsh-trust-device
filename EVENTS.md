# EVENTS

带日期的事件日志：发布、故障、外部事件、关键决策。只追加，不改写。

## 2026-12-04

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
