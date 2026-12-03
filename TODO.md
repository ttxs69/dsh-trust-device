# TODO

## v0.1.x（已发布）
- [x] owner-only 精确路由：`/api/__trust/status`、`/api/__trust/renew`
- [x] 侧栏入口 + 弹出面板：授权链接二维码、复制、本机重新登录
- [x] 滑动续期（页面加载时距上次 >20h 则后台续期）
- [x] 二维码编码器：v1–v10 码字流与 qrcode 参考库逐字节一致，jsQR 独立解码通过（含随机/中文样本）

## 下一步
- [x] **二维码 v7+ 解码失败**：两处 bug——对齐图案跳过规则错误（只应跳过与定位图案重叠的三个中心），以及不等长分块时长块应排在后面（ISO 18004）。已修复
- [ ] **`cookieMaxAgeDays` 调回 90**：有了滑动续期，闲置设备应短寿命。改 `~/.dsh/profiles/web/cordis.patch.yml` 的 `connection.cookieMaxAgeDays`，HMR 生效后用 curl 验证新 cookie 的 Max-Age
- [ ] **面板显示 cookie 剩余天数**：HttpOnly cookie 读不到；改为状态路由返回本进程 cookie 的签发/过期时间（服务端可从 BrowserAuth 的认证结果推导，或由续期路由记录上次续期时间到 localStorage 已有；需要确认 DSH 是否暴露 cookie 载荷）
- [ ] **v10 以上的二维码**：若将来授权 URL 变长（例如公网域名更长），需要 v11+ 的容量表和对齐位置表；目前只到 v10
- [ ] **发布**：`npm publish` 前补 `README` 安装说明、`npm pack` 产物检查、LICENSE；考虑在 awesome-dsh-plugin 提交 PR
- [x] **测试**：`test/qr.test.mjs`（node:test），`npm test` 可跑
- [ ] **i18n**：面板文案目前只有中文；按 DSH `ctx.locale` 的模式做 zh/en

## 想法
- 面板里列出"已信任的设备"：DSH 没有设备级会话（所有浏览器共享 owner Peer），做不到按设备撤销；只能整体撤销（删 credential 记录 + 重启）。文档里说清楚。
- 续期改为可配置间隔（`renewIntervalHours`）。
