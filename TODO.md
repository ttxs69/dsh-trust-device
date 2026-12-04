# TODO

## 已完成
- [x] v0.1.0：owner-only 精确路由 `/api/__trust/status`、`/api/__trust/renew`；侧栏入口 + 弹出面板（授权链接二维码、复制、本机重新登录）
- [x] 二维码编码器：v1–v10 码字流与 qrcode 参考库逐字节一致，jsQR 独立解码通过（含随机/中文样本）
  - 修了两处 bug：对齐图案跳过规则（只跳过与定位图案重叠的三个中心）；不等长分块时长块排在后面（ISO 18004）
- [x] `test/qr.test.mjs`（node:test），`npm test` 可跑
- [x] v0.2.0：`cookieMaxAgeDays` 调回 90；状态路由解码 cookie 载荷（请求已由 connection 验签，纯展示）返回 issuedAt/expiresAt/remainingDays；面板显示到期/剩余天数 + "立即续期"；自动续期改为按已用天数触发
- [x] iOS 主屏幕 App 的 cookie 与 Safari 隔离 → 公开的 `/__trust/pwa` 登录页 + 按安装生成的 manifest（start_url 带 token），扫码 → 分享 → 添加到主屏幕，不用粘贴
- [x] 面板精简：一张码 + 一句话，其余收进「更多」
- [x] 修亮色主题下深底深字：颜色从宿主侧栏取，e2e 断言对比度 ≥ 4.5:1
- [x] 所有路由注册走 `ctx.effect`（remove 时正确释放；重复公开路由容忍）
- [x] 设备日志（build + UA → `~/.dsh/logs/trust-device.log`）+ 旧 bundle 自愈（host 公布 clientBuild，浏览器不一致则 reload 一次）
- [x] `test/e2e.mjs`（`npm run test:e2e`）：无头 Chrome 以 iPhone/iPad 设备描述、全新 cookie 罐子跑完 安装页 → manifest → GUI → 面板 → 对比度 → build 自检
- [x] i18n：面板 zh/en（跟随 DSH `ctx.locale`），安装页按 `navigator.language`
- [x] `renewAfterElapsedDays` 插件 config（默认 1）
- [x] 开发备忘：已链接包的 host 侧改动不会被 HMR 替换，需 `dsh plugin --profile web remove` + `add`（或重启 DSH）

## 下一步
- [ ] **发布 v0.3.0**：`npm pack` 产物检查 → `npm publish`（需确认 npm 登录态与包名可用）→ 在 awesome-dsh-plugin 提交 PR
- [ ] **README 校对**：安装说明改为 npm 包名；补充 config 与 i18n 说明
- [ ] **v11+ 二维码**：当前授权链接 ~100 字符 → v6，余量充足；只在 URL 显著变长时再做

## 想法
- "已信任的设备列表"做不到：DSH 所有浏览器共享一个 owner Peer，没有设备级会话；只能整体撤销（删 credential 记录 + 重启）。文档里说清楚。
- 续期时顺便提示"当前网络路径"（直连/Peer Relay/DERP），复用 Tailscale 的状态——超出本插件范围，另起。
