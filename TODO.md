# TODO

## 已完成
- [x] v0.1.0：owner-only 精确路由 `/api/__trust/status`、`/api/__trust/renew`；侧栏入口 + 弹出面板（授权链接二维码、复制、本机重新登录）
- [x] 二维码编码器：v1–v10 码字流与 qrcode 参考库逐字节一致，jsQR 独立解码通过（含随机/中文样本）
  - 修了两处 bug：对齐图案跳过规则（只跳过与定位图案重叠的三个中心）；不等长分块时长块排在后面（ISO 18004）
- [x] `test/qr.test.mjs`（node:test），`npm test` 可跑
- [x] v0.2.0：`cookieMaxAgeDays` 调回 90；状态路由解码 cookie 载荷（请求已由 connection 验签，纯展示）返回 issuedAt/expiresAt/remainingDays；面板显示到期/剩余天数 + "立即续期"；自动续期改为按已用天数（≥1 天）触发
- [x] 开发备忘：已链接包的 host 侧改动不会被 HMR 替换，需 `dsh plugin --profile web remove` + `add`（或重启 DSH）

## 下一步
- [ ] **v11+ 二维码**：若授权 URL 变长需要更高版本（容量表、对齐位置表扩展到 v40 或至少 v20）
- [ ] **i18n**：面板文案目前只有中文；按 DSH `ctx.locale` 的模式做 zh/en
- [ ] **续期间隔可配置**：`renewAfterElapsedDays`（默认 1）作为插件 config
- [ ] **发布**：`npm publish` 前 `npm pack` 产物检查、README 安装说明校对；在 awesome-dsh-plugin 提交 PR
- [ ] **端到端测试**：用 Playwright/DSH 模拟器验证面板渲染、扫码登录、自动续期链路

## 想法
- "已信任的设备列表"做不到：DSH 所有浏览器共享一个 owner Peer，没有设备级会话；只能整体撤销（删 credential 记录 + 重启）。文档里说清楚。
- 续期时顺便提示"当前网络路径"（直连/Peer Relay/DERP），复用 Tailscale 的状态——超出本插件范围，另起。
