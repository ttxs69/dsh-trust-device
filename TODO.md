# TODO

## 已完成（v0.1.0 → v0.3.0，已推 GitHub ttxs69/dsh-trust-device）
- [x] owner-only 精确路由 `/api/__trust/status`、`/api/__trust/renew`；侧栏入口 + 面板
- [x] 二维码编码器 v1–v10（与 qrcode 参考库逐字节一致；jsQR 解码通过）；`npm test`（test/qr.test.mjs）
- [x] `cookieMaxAgeDays` 90 + 滑动续期（`renewAfterElapsedDays` config，默认 1）；面板显示剩余天数 / 立即续期
- [x] iOS PWA：`/__trust/pwa` 登录页 + 按安装生成的 manifest（start_url 带 token）；扫码 → 分享 → 添加到主屏幕
- [x] 面板精简（一张码一句话，其余「更多」）；亮色主题可读（颜色取自宿主侧栏）
- [x] 所有路由注册走 `ctx.effect`（remove 正确释放）
- [x] 设备日志 build+UA → `~/.dsh/logs/trust-device.log`；旧 bundle 自愈（clientBuild）
- [x] `test/e2e.mjs`（`npm run test:e2e`，无头 Chrome + iPhone 描述符 + 全新 cookie 罐子）
- [x] i18n zh/en（面板跟随 ctx.locale，安装页按 navigator.language）
- [x] npm login 完成（ttxs69）；未发布任何版本（unscoped 名未被占用）

## 进行中：改名 + CI 自动发布（本轮未完成，代码尚未提交）
- [ ] 包名改为 **`@ttxs69/dsh-trust-device`**：改 `package.json`（name/repository/bugs/homepage）、`cordis.patch.yml` 的 row `name`、README 的安装/卸载命令
- [ ] 生成 `package-lock.json`（`rm -rf node_modules package-lock.json && npm install`），CI 需要 `npm ci`
- [ ] 新增 `.github/workflows/ci.yml`（push/PR：npm ci + npm test + npm pack --dry-run）
- [ ] 新增 `.github/workflows/release.yml`（tag v* → 校验 tag==version → `npm publish --access public --provenance`，permissions id-token: write，environment release）
- [ ] 本地重新 link：`dsh plugin --profile web remove dsh-trust-device` → `add /Users/sarace/dev/dsh-trust-device`；用 cookie 罐 /tmp/dsh-cookie7.txt 验证 `/api/__trust/status` 200、`/__trust/pwa` 200
- [ ] README 加「Releasing」段；提交、推送
- [ ] npmjs.com 配置 Trusted Publisher（GitHub Actions / ttxs69/dsh-trust-device / release.yml）——新包需先在 npm 站点为"新包"预配置 trusted publisher（用户操作）
- [ ] `git tag v0.3.0 && git push origin v0.3.0` 触发 CI 发布；`gh run watch`；`npm view @ttxs69/dsh-trust-device version` 确认
- [ ] 发布后在 awesome-dsh-plugin 提交 PR

## 之后
- [ ] v11+ 二维码（仅当授权 URL 显著变长；当前 ~100 字符 = v6）

## 环境备忘（压缩后继续用）
- DSH web 进程由用户在 fish 终端手动启动（pid 81856，2026-12-04 08:44），launch token 只在该终端；服务端验证用已签发 cookie：`-b /tmp/dsh-cookie7.txt`（对 ts.net 主机名有效，跨 DSH 重启有效）
- 已链接包的 host 侧改动 HMR 不替换：必须 remove + add；改 `~/.dsh/profiles/web/cordis.patch.yml` 的 connection 配置会 HMR 重载 connection 并断开当前会话
- 不要用后台 `terminal_send` 控制 pty 里的前台进程（作业结束会 SIGTERM 它）；`npm publish` 的 EOTP 需要用户在浏览器确认 2FA
- DERP：900 sg（derp.huisa.win）、901 hz（derp-hz.huisa.win:8443，阿里云杭州 218.244.143.45，自建 LE 证书 acme.sh DNS-01，cron 续期）；两端 home DERP = hz；40 分钟监控零翻动
- Playwright 可用：`createRequire('/Users/sarace/jobsync/package.json')` + `chromium.launch({channel:'chrome', args:['--no-proxy-server']})`
