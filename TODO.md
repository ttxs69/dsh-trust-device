# TODO

## 已完成（v0.3.0，npm 首版已发布 `@ttxs69/dsh-trust-device@0.3.0`，2026-12-04）
- [x] owner-only 精确路由 `/api/__trust/status`、`/api/__trust/renew`；侧栏入口 + 面板
- [x] 二维码编码器 v1–v10（与 qrcode 参考库逐字节一致）；`npm test`
- [x] `cookieMaxAgeDays` 90 + 滑动续期；面板显示剩余天数
- [x] iOS PWA：`/__trust/pwa` 登录页 + manifest（start_url 带 token）
- [x] 面板精简；亮色主题可读；所有路由注册走 `ctx.effect`；设备日志；旧 bundle 自愈
- [x] `test/e2e.mjs`；i18n zh/en
- [x] 改名为 `@ttxs69/dsh-trust-device`；`ci.yml` + `release.yml`（OIDC Trusted Publishing + provenance）；README Releasing；本机 web profile 已重新 link

## 进行中：启用 CI 发布
- [x] 首版手动发布（npm 不支持对新包用 OIDC 首发：npm/cli#8544、npm/documentation#1926）
- [ ] npmjs.com → 包 Settings → Publish access → 添加 Trusted Publisher：`ttxs69` / `dsh-trust-device` / `release.yml` / `release`（用户操作，已打开页面）
- [ ] 验证 CI 发布：bump 到 0.3.1，`git tag v0.3.1 && git push origin v0.3.1`，`gh run watch`，`npm view`
- [ ] 发布后向 awesome-dsh-plugin 提 PR

## 之后
- [ ] v11+ 二维码（仅当授权 URL 显著变长；当前 ~100 字符 = v6）

（压缩后继续用）
- DSH web 进程由用户在 fish 终端手动启动（pid 81856，2026-12-04 08:44），launch token 只在该终端；服务端验证用已签发 cookie：`-b /tmp/dsh-cookie7.txt`（对 ts.net 主机名有效，跨 DSH 重启有效）
- 已链接包的 host 侧改动 HMR 不替换：必须 remove + add；改 `~/.dsh/profiles/web/cordis.patch.yml` 的 connection 配置会 HMR 重载 connection 并断开当前会话
- 不要用后台 `terminal_send` 控制 pty 里的前台进程（作业结束会 SIGTERM 它）；本地首发用 `nohup script -q <log> npm publish --access public </dev/null &`，从日志里取 auth/cli 链接给用户；本地不能加 `--provenance`
- DERP：900 sg（derp.huisa.win）、901 hz（derp-hz.huisa.win:8443，阿里云杭州 218.244.143.45，自建 LE 证书 acme.sh DNS-01，cron 续期）；两端 home DERP = hz；40 分钟监控零翻动
- Playwright 可用：`createRequire('/Users/sarace/jobsync/package.json')` + `chromium.launch({channel:'chrome', args:['--no-proxy-server']})`