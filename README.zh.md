# @ttxs69/dsh-trust-device

[English](README.md) | 中文

> 给**已经在用 Tailscale** 的人：手机扫一下二维码就能登录 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 网页版——浏览器里直接用，或者装成 iOS 主屏幕 App。**不另开端口、不碰 DSH 的鉴权、零依赖。**

**状态：** 早期（v0.5.x），活跃维护中——接口可能变动。 · [MIT](LICENSE) · [npm 上的 `@ttxs69/dsh-trust-device`](https://www.npmjs.com/package/@ttxs69/dsh-trust-device)

[安装](#安装) · [连接手机](#连接手机) · [工作原理](#工作原理) · [为什么是极简](#为什么是极简) · [什么时候不用它](#什么时候不用它) · [前置条件](#前置条件) · [安全模型](#安全模型) · [常见问题](#常见问题)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/panel-dark.png">
  <img src="docs/panel-light.png" alt="「远程访问」面板：一张二维码，配一句话提示「手机相机扫码，然后在打开的页面里：分享 → 添加到主屏幕」" width="420">
</picture>

_面板就这些：一张二维码、一句话。其余都在**更多**里。_

## 功能

- **扫一次码就登录**——二维码编码的是 DSH 自己的已认证链接；打开的页面完成登录，并引导你「添加到主屏幕」。
- **滑动续期**——每次使用页面都会静默续期会话 Cookie，常用的设备永远不会掉登录。
- **iOS 主屏幕 App**——按安装实例生成 manifest，装好的 App 首次启动时在自己的 Cookie 罐里自行登录。
- **什么都不新增**——不开监听端口、不代理流量、不签自己的凭据、不碰 DSH 鉴权内部。插件只做三件事：拿链接、画二维码、续 Cookie。一个依赖，30 KB。

## 为什么是极简

DSH 的会话 Cookie 和启动 token 由宿主自己管，签名密钥在 DSH 的凭据存储里。**这个插件不替换那套机制，只是让它对手机友好**：把 token 变成二维码，把 Cookie 续期自动化，让 PWA 能自己登录。

这意味着「谁能登录」由两层决定：**能连到 `dsh web`**（网络层，通常是你的 tailnet）和**扫到了你展示的二维码**（物理层）。插件不在这两层之间再加自己的用户、设备或密码体系——加了就得自己签凭据、自己管撤销、自己开端口，那是另一个量级的东西（见[什么时候不用它](#什么时候不用它)）。

## 安装

```sh
# 电脑：一条命令，不用重启
dsh plugin --profile web add @ttxs69/dsh-trust-device
# → DSH 侧栏底部出现「远程访问」

# 手机：相机 → 扫码 → 打开的页面自动登录本设备
#       可选：Safari 分享 → 添加到主屏幕（需要 HTTPS）
```

手机必须能访问 `dsh web`，PWA 流程还需要 HTTPS——见[前置条件](#前置条件)；用 Tailscale 的话只需一条命令（`tailscale serve`）。

> [!IMPORTANT]
> 二维码**就是**登录凭证：谁扫到谁就能登录。只给你信任的设备看，不要把真实面板的截图发出去。（上面那张编码的是示例地址。）

用本地目录安装：`dsh plugin --profile web add /path/to/dsh-trust-device`。bundle patch 会插入一行 Loader 配置（`inject: [connection, webServer, webApp]`），无需重启即生效；链接的本地目录若改了宿主侧代码不会热替换——先 `remove` 再 `add`。

## 工作原理

- 面板向 DSH 请求它的**已认证 URL**（就是 `dsh web` 启动时打印的那条带 token 的链接），编码成二维码。插件自己不保存、不生成 token。
- 二维码打开的页面用 token 向 DSH 换取会话 Cookie，然后提供一个**按安装实例生成的 Web App manifest**，其 `start_url` 同样带着 token——于是装好的 App 首次启动时能用自己的独立 Cookie 罐登录。
- 每次使用页面都会静默续期 Cookie（滑动过期），常用设备永远不会撞上 90 天的墙。

## 什么时候不用它

- **你只在这台电脑上的一个浏览器里用 DSH**——自带的启动链接就够了。
- **你没有 Tailscale 也不想装**——那你需要一个自己解决网络的方案。社区里有成熟的：[dsh-mobile](https://github.com/saya-ch/dsh-mobile)（配对 + 设备管理 + 多种隧道 + 移动端布局）、[dsh-pocket](https://github.com/shaobeichen/dsh-pocket)、[ds-harness-remote](https://github.com/liguobao/ds-harness-remote)。它们都比这个插件大得多，因为它们把网络和凭据都自己做了。
- **你需要按设备撤销登录、推送到手机、或重新排布手机界面**——同样是上面的方案。这个插件的信任边界就是网络层：撤销设备在 Tailscale 做（见[日常使用](#日常使用)），不在插件里做。
- **你要给无法逐个信任的人开放远程访问**——这个插件的信任模型是「能连到 `dsh web`，并且扫到了你展示的二维码」。请先在 DSH 前面加一层身份验证。

## 连接手机

**扫一次码就够了。** 电脑：DSH → 侧栏底部的**远程访问**。手机：用相机扫码并打开链接。页面自动完成登录，然后：

- **只用浏览器**（HTTP 或 HTTPS 均可）：点「先在 Safari 里用一下」，结束。
- **全屏 App**（iOS/iPadOS，需要 HTTPS）：就在这一页，Safari **分享 → 添加到主屏幕**。装好的 App 首次启动时会在自己的 Cookie 罐里自行登录。

复制粘贴只是兜底：面板的**复制二维码链接**用于不方便扫码的设备，**复制访问地址**是不带 token 的 DSH 地址，给已登录的设备用，不能用于安装页。页面只会在没带链接打开、或链接因 `dsh web` 重启而失效时才要求粘贴——这时重新扫新二维码即可。

## 日常使用

什么都不用做。每次使用页面都会静默续期 Cookie；持续使用的设备永远不会掉登录。

- **闲置 90 天**：面板或 App 会要一次授权链接；从任一已登录设备复制粘贴过来即可。
- **设备丢失**：在 Tailscale 管理后台把它从 tailnet 移除（Machines → 该设备 → Remove）。它立刻连不到 DSH，也不需要动插件——这是把网络层当信任边界的直接好处：一个后台管所有设备，所有 tailnet 服务一起断。
- **要一次性终止所有浏览器会话**：删除 `$DSH_HOME/.credentials.yaml`（默认 `~/.dsh`）里的 `client-connection/browser-session` 记录并重启 `dsh`。重启同时会轮换启动 token，旧的二维码和链接随之失效。

## 前置条件

插件与网络无关：不调用 Tailscale（或任何其他 VPN），只用 DSH 公布的地址拼链接。

> [!NOTE]
> **纯浏览器使用走普通 `http://` 也可以**（例如局域网里的 `http://192.168.x.x:3080`）：DSH 的会话 Cookie 是 `HttpOnly; SameSite=Strict`，只有当 DSH 自己的监听器终结 TLS 时才带 `Secure`，所以登录、二维码、滑动续期都能用。没有 HTTPS 时*不能*用的是：
>
> - **iOS 主屏幕 App（PWA）。** Web App manifest 需要安全上下文；在 `http://` 下「添加到主屏幕」得到的是书签式快捷方式，不是独立 App。
> - **复制按钮。** `navigator.clipboard` 仅在安全上下文可用；请手动选中链接复制。
> - **传输隐私。** token 和 Cookie 明文过网。可信局域网可以接受，公网不行。

**PWA 流程必须有 HTTPS。** 推荐 [Tailscale](https://tailscale.com)（`tailscale serve --bg http://127.0.0.1:3080`）——有效证书、只有你的 tailnet 能访问、不向公网暴露任何东西，而且顺带给了你设备管理。任何等价方案都行：WireGuard/ZeroTier 私有网络加自建 HTTPS 反向代理，或者公网域名加 Caddy/nginx——后一种情况下任何知道地址的人都能连到 DSH，启动 token 是唯一防线，请在前面加一层身份验证（如 Cloudflare Access）。

### 没有 Tailscale？

**Tailscale 是最简单的路线**，本文也以它为准：个人免费，不需要 VPS、域名、证书或端口转发——电脑和手机各装一个，跑 `tailscale serve`，设置 `publicUrl`，完成。

如果你不想跑 VPN 类客户端，这个插件仍然能用，但你要自己解决「谁能连到 DSH」——这恰恰是 Tailscale 替你做掉的那部分。按手头已有的条件选：

- **有 VPS（中国大陆内延迟最好）：** 从电脑反向隧道到 VPS（[rathole](https://github.com/rapiz1/rathole) 或 frp），在 VPS 上用 Caddy/nginx 终结 HTTPS，并在前面加一层认证——否则任何知道地址的人都能连到 DSH。中国大陆未备案域名的 443 会被阻断，请用非标端口和 DNS-01 证书。
- **只有托管在 Cloudflare 的域名（中国大陆以外）：** `cloudflared tunnel --url http://127.0.0.1:3080` 一条命令即可得到 HTTPS 地址；前面加 Cloudflare Access。免费版节点在境外，从中国大陆访问慢且不稳。
- **家用路由器端口转发：** 不推荐——多数家庭宽带没有公网 IPv4，自签证书还会卡住 PWA 流程。

无论选哪种，在 web profile 里设置：`web-runtime.publicUrl: https://<该地址>/` 和 `connection.trustedHosts: [<该主机名>]`。

## 安全模型

**信任边界。** 这个插件不建立自己的身份体系。能登录 DSH 的设备必须同时满足：① 在网络层能到达 `dsh web`（Tailscale 下就是你的 tailnet 成员）；② 物理上扫到了你展示的二维码。前者由你的网络方案管，后者由你看管屏幕。撤销一台设备 = 把它从网络层移除；这个插件里没有、也不该有第二个「撤销」入口。

**插件自己做什么。**

- 两个 `/api/__trust/*` 路由跑在 connection 共享的 `/api` 通道上：先过 Host/Origin 围栏和 Cookie 鉴权，只有 **owner** 对端能到达精确路由。未鉴权调用得到 `401`。token URL 只会展示给已经持有等价 Cookie 的浏览器。
- `/__trust/pwa` 及其 manifest 是公开的、不含任何秘密；页面只是把用户粘贴的 token 转发给 DSH 自己的兑换路由。
- 状态路由解析浏览器 Cookie 的 JSON 载荷（`issuedAt`/`expiresAt`）仅用于展示——签名已由 connection 校验过。
- Cookie 为 HttpOnly、SameSite=Strict、仅限本主机；签名密钥从不离开 DSH 的凭据存储。插件不读、不写、不缓存它。

## 常见问题

**面板显示 401，或安装页提示链接已失效。**
`dsh web` 重启过，启动 token 轮换了。在电脑上重新扫一次新二维码；已安装的设备不受影响（它们的 Cookie 由持久密钥签名，与启动 token 无关）。

**「添加到主屏幕」给的不是全屏 App。**
页面是通过普通 `http://` 打开的。Web App manifest 需要 HTTPS——见[前置条件](#前置条件)。

**复制按钮没反应。**
同一个原因：`navigator.clipboard` 仅在安全上下文可用。手动选中链接复制，或者改用 HTTPS。

**手机连不上电脑。**
手机不在电脑所在的网络里（Tailscale 断开，或地址变了）。Cookie 绑定主机名，局域网 IP 变了也需要重新登录。

**丢了手机，怎么把它踢下线？**
Tailscale 管理后台移除那台设备。插件没有单独的「撤销设备」——理由见[安全模型](#安全模型)。

## 配置

bundle patch 插入插件行时带一份默认配置，可在 profile 中修改：

| 键                      | 默认值 | 含义                                    |
| ----------------------- | ------ | --------------------------------------- |
| `renewAfterElapsedDays` | `1`    | 滑动续期：Cookie 使用满这么多天后续期。 |

界面文字跟随 DSH 的语言（zh/en）；安装页跟随手机语言。

## 开发

TypeScript，用 [tsdown](https://tsdown.dev) 构建；`lib/` 是提交进仓库的构建产物（`npm run build`），必须与 `src/` 保持一致。

- `src/index.ts` —— 宿主侧（两个需鉴权的路由、公开的 PWA 页面 + manifest；对用到的 DSH 服务只做结构化类型声明）
- `src/client.ts` —— 浏览器侧（侧栏入口、面板；打包时内联 `qrcode-generator`，只有 `react` 来自宿主）
- `src/pwa-page.ts` —— 公开安装页
- `npm run check` —— 唯一质量门：Biome lint/format、`tsc --noEmit`、构建、单元测试、README 配对检查，以及 `lib/` 与提交的构建一致。CI 跑的就是它。
- `npm test` —— `test/qr.test.ts`（版本 1–10 可被 jsQR 解码、UTF-8）和 `test/apply.test.ts`（路由、状态载荷、manifest、Cookie 解析，对着假宿主）
- `npm run test:e2e` —— `test/e2e.mjs`，针对真实 `dsh web`（需要 `tailscale serve`、curl cookie 罐路径放在 `DSH_COOKIE_JAR`、Google Chrome）
- `npm run dev` —— 开发循环：一次性的 `dev` profile 跑在 `127.0.0.1:3099`（`dev.patch.yml`），直接 import `src/index.ts` 并在每次编辑后重载，与 3080 上的生产实例并存。浏览器侧仍来自 `lib/client.js`，所以同时跑着 `npx tsdown --watch`。不要在生产 profile 里开 `hmr.root`。
