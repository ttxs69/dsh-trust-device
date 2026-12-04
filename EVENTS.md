# EVENTS

带日期的事件日志：发布、故障、外部事件、关键决策。只追加，不改写。

## 2026-12-04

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
