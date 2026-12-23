# ProxyNexus

ProxyNexus 集中维护 Clash / Mihomo 客户端使用的通用扩展脚本：

- [`proxynexus.js`](proxynexus.js)：全平台统一核心扩展脚本，通过 `main(config)` 保留全部服务分流与测速规则，并通过顶部 `TAILSCALE_MODE` 控制 Tailscale 处理方式（默认 `"none"` 纯净版可直接用于公开分享与 FlClash 0.9.6+ 原生开关；`"direct"` 用于桌面端配合官方 Tailscale App；`"ts"` 用于 iPhone 等需脚本内置 `type: tailscale` 节点的设备）。

脚本面向支持 Mihomo 配置结构、JavaScript 覆写接口和 HTTP rule-provider 的客户端。客户端及内核版本可能影响具体支持情况；导入后应在客户端检查生成的配置与规则提供者状态。

## 快速使用与各端链接

| 使用场景 | `TAILSCALE_MODE` | 订阅 / 更新链接 | 说明 |
| --- | --- | --- | --- |
| **公开分享给朋友（全平台通用）** | `"none"`（默认） | `https://raw.githubusercontent.com/Chase07/ProxyNexus/main/proxynexus.js` | 不含个人凭据，不注入 Tailscale 节点/DNS/规则，也不排斥 FlClash 原生 TUN。若朋友电脑同时装有官方 Tailscale 客户端且开启 TUN，可将其顶部 `TAILSCALE_MODE` 改为 `"direct"`。 |
| **小米 17 Pro（FlClash 0.9.6+ 原生开关）** | `"none"` | `http://<MacMini_Tailscale_IP>:18080/s/<AUTH_TOKEN>/proxynexus.js` | 通过 `proxynexus-serve` 合并 GCP 出口节点；Tailscale 直接开启 FlClash UI 原生开关。 |
| **Mac / Windows 电脑（官方 Tailscale 客户端）** | `"direct"` | `http://<MacMini_Tailscale_IP>:18080/s/<AUTH_TOKEN>/proxynexus_direct.js` | 合并 GCP 出口节点，并添加官方 Tailscale `DIRECT` 与 `tun.route-exclude-address` 放行规则。 |
| **iPhone（Mihomo 内置 Tailscale）** | `"ts"` | `http://<MacMini_Tailscale_IP>:18080/s/<AUTH_TOKEN>/proxynexus_ts.js` | 合并 GCP 出口节点，并注入内置 `type: tailscale` 节点、`ts://Tailscale` 与 `TAILSCALE_HOSTS`。 |
| **OpenWrt / OpenClash（如 F50，无 Tailscale）** | `"none"` | `https://<公网HTTPS入口>/sub/<SUB_AUTH_TOKEN>/f50.yaml` | OpenClash 订阅列表不支持直接消费 JS URL；由 `proxynexus-serve` 拉取上游 YAML、执行 [`proxynexus.js`](proxynexus.js)（`none` 模式 + 服务端 GCP 节点）并返回可刷新的 Clash YAML。详见 [proxynexus-serve 说明](docs/proxynexus-serve.md#六openwrt--openclashf50--mu300公网-https-接入方案)。 |

> 向后兼容：`proxynexus-serve` 仍临时保留旧路径别名 `override_mobile_native.js`（`"none"`）、`override_desktop.js`（`"direct"`）与 `override_mobile.js`（`"ts"`）。

## 处理流程

脚本按顺序完成以下工作：

1. 从 `config.proxies` 读取当前配置中的静态节点，并按节点名称筛选候选集。
2. 为 APNs、YouTube、OpenAI/ChatGPT、Google/Gemini（含 Antigravity）、Claude、X/Grok、Meta/Muse、GitHub 和富途牛牛/老虎证券/嘉信理财（`Brokers`）创建服务策略组、自动测速组或故障转移组。
3. 当顶部 `GCP_SS_SERVER` 与 `GCP_SS_PASSWORD` 均非空时，自动注入 Shadowsocks-2022 中转节点 `GCP-Relay`（通过 `dialer-proxy` 经独立 `GCP_Relay` `select` 组中转，优先使用仅筛选美国与日本节点的 `GCP_Relay_Auto` `url-test` 组并保留全部单节点）；当顶部 `GCP_REALITY_UUID`、`GCP_REALITY_PUBLIC_KEY`、`GCP_REALITY_SHORT_ID` 均非空（且 `GCP_REALITY_SERVER` 非空或已提供 `GCP_SS_SERVER` 复用）时，自动注入 VLESS-Reality 直连节点 `GCP-Direct`。两者同时启用时额外创建 `GCP_Exit_Auto`（`url-test` 对比 `GCP-Direct` 与 `GCP-Relay`）与 `GCP_Exit`（`select` 在 `GCP_Exit_Auto` / `GCP-Direct` / `GCP-Relay` 间切换），并创建各自独立的 `type: fallback` 自动容灾组（`Google_GCP`、`ChatGPT_GCP`、`Claude_GCP`、`Muse_GCP`，每 `120` 秒探测一次）：正常时优先走 `GCP_Exit`（单路启用时直指该节点），失效时自动回退各自原服务自动组；默认全留空时不生成 GCP 节点，自动回退原服务测速组。
4. 保留机场已有的 `♻️ 自动选择` 组位置与测速参数（并将原配置策略组与 `proxy-providers` 中已知明文 `http://` `generate_204` 测速地址自动升级为 `https://`），同时对其静态节点名单应用统一筛选（按节点名称排除机场信息、纯 `IPv6/V6`、无痕/宽频/边缘、纯联通及超过 `3.0` 倍的节点，放行明确标注 `双栈`/`dual-stack` 的双栈节点，不限制地区，不展开 `proxy-providers`）；缺少 `♻️ 自动选择` 时按同一标准用 `https://www.gstatic.com/generate_204` 新建（每 `600` 秒测速一次），并在找到“手动选择”组时加入该组。
5. 注册服务规则集，并把服务规则放在原配置规则之前（`YouTube_Auto` 置于 AI 与 Google 规则之前，避免视频流量落入 `GCP-Relay` / `GCP-Direct`）。
6. 在原配置未启用 `sniffer` 时补齐默认域名嗅探配置，防止纯 IP 连接绕过域名规则。
7. 将更新后的配置返回给客户端。

## 服务分流

| 服务组 | 测速网址 | 候选节点 | 静态兜底域名 | 远程规则集 |
| --- | --- | --- | --- | --- |
| `APNs_Auto` | `https://captive.apple.com/hotspot-detect.html`（预期 HTTP 200） | 名称标记为美国、日本、新加坡、香港的通用服务候选 | `push.apple.com`、`push.apple.com.cn` 及模块列出的其他域名和 IP 网段 | — |
| `YouTube_Auto` | `https://www.youtube.com/` | 通用服务候选，允许香港 | `youtube.com`、`googlevideo.com`、`ytimg.com`、`youtu.be` | `youtube.mrs` |
| `ChatGPT_Auto` | `https://chatgpt.com/` | AI 候选（启用 GCP 出口时规则转入 `ChatGPT_GCP`） | `openai.com`、`chatgpt.com`、`oaistatic.com`、`oaiusercontent.com` | `openai.mrs` |
| `Google_Auto` | `https://www.google.com/` | 原配置自带“♻️ 自动选择”时取 AI 候选中名称标记为美国的节点，否则取美国、日本、新加坡、台湾节点 | Gemini/Antigravity/Google 核心与账号登录（启用 GCP 出口时转入 `Google_GCP`）：`gemini.google.com`、`aistudio.google.com`、`makersuite.googleapis.com`、`bard.google.com`、`deepmind.google`、`antigravity.google`、`antigravity.google.com`、`antigravity-unleash.goog`、`generativelanguage.googleapis.com`、`cloudcode-pa.googleapis.com`、`daily-cloudcode-pa.googleapis.com`、`aicode.googleapis.com`、`businessaicode.googleapis.com`、`cloudaicompanion.googleapis.com`、`jetski-webchannel.googleapis.com`、`oauth2.googleapis.com`、`www.google.com`、`google.com`、`www.google.com.hk`、`google.com.hk`、`accounts.google.com`、`consent.google.com`、`myaccount.google.com`、`families.google.com`、`passwords.google.com`、`recaptcha.google.com`、`accountsettings-pa.googleapis.com`、`people-pa.googleapis.com`、`android.apis.google.com`、`android.clients.google.com`、`one.google.com`、`subscriptionsmanagement-pa.googleapis.com`、`subscriptionsmobile-pa.googleapis.com`、`payments-pa.googleapis.com`、`payments.google.com`；其余 Google：`google.com`、`google.com.hk` | `google-gemini.mrs`（启用时转入 `Google_GCP`）、`google.mrs`（始终走 `Google_Auto`） |
| `Claude_Auto` | `https://claude.ai/` | AI 候选（启用 GCP 出口时规则转入 `Claude_GCP`） | `claude.ai`、`anthropic.com` | `anthropic.mrs` |
| `SpaceX_Auto` | `https://x.com/` | AI 候选 | `grok.com`、`x.ai`、`grok.x.com`、`x.com`、`twitter.com`、`twimg.com`、`t.co` | `xai.mrs`、`x.mrs`、`twitter.mrs` |
| `Meta_Auto` | `https://meta.ai/` | AI 候选中名称标记为美国或新加坡的节点 | `muse.ai`（启用 GCP 出口时转入 `Muse_GCP`）、`meta.ai`（始终走 `Meta_Auto`） | `facebook.mrs`、`instagram.mrs`、`threads.mrs`、`whatsapp.mrs`、`messenger.mrs`、`meta.mrs`、`oculus.mrs` |
| `GitHub_Auto` | `https://github.com/` | 通用服务候选，允许香港 | `github.com`、`githubusercontent.com` | `github.mrs` |
| `Brokers`（`select`：默认 `Brokers_HK`，可选 `Brokers_SG` 与港/新单节点，含手动备选“宽频”节点） | `https://www.futuhk.com/`（`fallback` 每 `600` 秒探测） | `Brokers_HK` 仅取香港候选；`Brokers_SG` 仅取新加坡候选；`Brokers` 列表末尾额外放开港/新“宽频”单节点手动备选 | `futunn.com`、`futu0.com`～`futu9.com`、`futuhk.com`、`futuhongkong.com`、`futusg.com`、`futu.cn`、`futu.com`、`futu.hk`、`futuinc.com`、`futubull.cn`、`futuchain.com`、`futuholdings.com`、`futustatic.com`、`fututrade.com`、`fututrustee.com`、`futubos.com`、`futuie.com`、`futuhainan.com`、`ftesop.com`、`futuapp.com`、`moomoo.com`、`moomooapp.com`、`moomoocn.com`、`moomoo.com.hk`、`moomoobull.com`、`collect.us.moomoocrypto.com`、`itiger.com`、`itigerup.com`、`laohu8.com`、`tigerbrokers.com`、`tigerbrokers.com.sg`、`tigerbrokers.com.hk`、`tigerbrokers.net`、`tigerbrokers.nz`、`tigerfintech.com`、`tigersecurities.com`、`itigertrader.com`、`tigertrader.app`、`tradeup.com`、`zhijianfengyi.cn`、`zhijianfengyi.com`、`schwab.com`、`schwab.com.cn`、`schwab.com.hk`、`schwab.com.sg`、`schwab.co.uk`、`schwabapi.com`、`schwabcdn.com`、`schwabbank.com`、`schwabinstitutional.com`、`schwabmoneywise.com`、`schwabfunds.com`、`schwabrt.com`、`aboutschwab.com`、`schwabassetmanagement.com`、`schwabplan.com`、`thinkorswim.com`、`tdameritrade.com` 及 `162.93.0.0/16` | `futu.mrs`、`itiger.mrs`、`schwab.mrs` |

所有服务专用组与 `♻️ 自动选择`（含脚本补建及原配置自带的静态节点名单）均会按节点名称排除纯 `IPv6/V6` 节点（同时放行明确标注 `双栈` / `dual-stack` 的双栈节点，如云的 `IPv6双栈 Gemini`、`IPV6双栈本地路由`）以及 `无痕` / `宽频` / `边缘` 标签节点（仍保留在“手动选择”中备用，且保留 `VIP6专属` 等正常编号节点）；这是名称标签筛选，不等于检测了节点的真实出口 IP 协议。ChatGPT 与 OpenAI 已共用 `ChatGPT_Auto`；Gemini 与 Google 共用 `Google_Auto`；X 与 Grok 共用 `SpaceX_Auto`。`YouTube_Auto` 位于 AI 与 Google 规则之前，使 YouTube 视频流量与 Google 其余宽泛流量（如 Drive/Photos 等）继续走机场节点；启用 GCP 出口（`GCP-Direct` / `GCP-Relay`）时，由 `Google_GCP`、`ChatGPT_GCP`、`Claude_GCP` 与 `Muse_GCP` 四个 `type: fallback` 自动容灾组分别承接 OpenAI/ChatGPT、Anthropic/Claude、Gemini/Antigravity/Google 核心及 `muse.ai`，正常优先走 `GCP_Exit`（两路同时启用时可在 `GCP_Exit_Auto` / `GCP-Direct` / `GCP-Relay` 间切换；单路启用时直指该路节点），探测失效时自动回退各自原服务自动组；Facebook、Instagram、WhatsApp 等 Meta 其余流量仍走 `Meta_Auto`。富途牛牛、老虎证券与嘉信理财共用 `Brokers`（`select` 组，默认第一项为仅含香港节点的 `Brokers_HK`，第二项为仅含新加坡节点的 `Brokers_SG`，并列出港/新单节点并在末尾额外放开港/新“宽频”单节点供手动备选）；其中 `Brokers_HK` 与 `Brokers_SG` 均采用 `type: fallback` 故障转移组（每 `600` 秒探测一次 `https://www.futuhk.com/`，开启 `lazy: true`），正常时固定使用顺位首个可用节点不主动切换，仅在失效时自动故障转移，避免在多地区或多 IP 之间频繁跳转触发券商与嘉信风控；其中 `futu.mrs`、`itiger.mrs` 与 `schwab.mrs` 来自 MetaCubeX 开源规则库（非券商官方域名清单），并保留 `schwab.com.cn`、`collect.us.moomoocrypto.com`、`162.93.0.0/16` 等静态兜底规则（部分补充条目参考社区 `forecho/broker-rules` 已核验域名整理）。当原配置已自带 `♻️ 自动选择` 时（例如 PAOLUZ），`Google_Auto` 只保留名称标记为美国的 AI 候选节点；当原配置没有自带 `♻️ 自动选择` 时（例如云），`Google_Auto` 保留名称标记为美国、日本、新加坡、台湾的 AI 候选节点。自动测速组的切换容差统一设为 `200ms`，单次测速超时为 `8000ms`。`SpaceX_Auto` 沿用 AI 候选并以 X 网址测速；香港节点因此不进入该合并组。Meta AI、Muse、Facebook、Instagram、Threads、WhatsApp、Messenger 和 Oculus/Quest 共用美国和新加坡节点组 `Meta_Auto`。测速只探测表中的网址，不代表该组内每个服务的登录状态、API 可用性或账号地区资格都已验证。

APNs 使用独立的 `APNs_Auto`，从名称标记为美国、日本、新加坡、香港的通用服务候选中测速。Mihomo URL-test 使用 HTTP `HEAD` 请求，因此测速目标采用支持 `HEAD` 的 Apple 连通性页面 `captive.apple.com/hotspot-detect.html`，预期状态为 HTTP 200。这只测 Apple 网站 HTTPS 443 的延迟，不验证设备侧 APNs 长连接。规则完整包含用户提供的 APNs 模块中的 3 条域名规则和 Apple 公布的 5 段 IPv4、4 段 IPv6 地址段，并额外覆盖日志中观测到的 `push.apple.com.cn`。其中 `akadns.net` 和 `apple.com.edgekey.net` 的匹配范围比 `push.apple.com` 更宽，可能让非推送的 Apple 相关流量也命中 `APNs_Auto`，需结合客户端活动记录验证。APNs 是设备共享的推送连接，命中后所有使用 APNs 的应用通知都会走 `APNs_Auto`，无法按应用单独分流。要影响 iPhone 推送，必须在承载 iPhone 流量的 Clash 客户端加载此脚本；仅在 Mac 加载不会改变 iPhone 的 APNs 路径。

Meta 产品远程集合包含 Facebook、Instagram、Threads、WhatsApp、Messenger、Meta 与 Oculus/Quest。集合内容由 MetaCubeX 的 geosite 库维护；它不是 Meta 官方域名清单，无法保证包含每个产品的所有新域名。已观测到的 `meta.ai` 与 `muse.ai` 使用静态 `DOMAIN-SUFFIX` 规则兜底；发现其他遗漏域名时，应先看连接日志，再补充到对应静态规则或上游规则集。

## 静态规则与远程规则集

每个服务定义里的 `rules` 是脚本直接生成的静态规则。例如：

```js
rules: ["DOMAIN-SUFFIX,gemini.google.com"]
```

生成时脚本会附上目标策略组，得到 `DOMAIN-SUFFIX,gemini.google.com,Google_Auto`。静态规则作为核心域名的兜底，不依赖远程规则集下载成功。

`ruleSets` 指定要加载的远程文件，以及该规则集在当前配置中的名称。例如：

```js
ruleSets: [{ name: "proxynexus_gemini", file: "google-gemini.mrs" }]
```

`name` 是配置内的 provider 名称；`file` 是上游仓库里的文件名。脚本把 `RULE_PROVIDER_BASE_URL` 和 `file` 拼接为下载地址，并生成类似 `RULE-SET,proxynexus_gemini,Google_Auto` 的路由规则。

当前基础地址指向 MetaCubeX 的 geosite MRS 文件目录：

```text
https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite
```

例如 Gemini 规则集地址为：

```text
https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/google-gemini.mrs
```

这些域名分类由 MetaCubeX 的开源规则库维护，不是相应服务厂商的官方域名清单，也不是客户端通过 DNS 自动发现的结果。脚本将 provider 设置为 `behavior: domain`、`format: mrs`，更新间隔为 `86400` 秒。下载优先使用配置中名称包含“手动选择”的 `select` 组；找不到时自动回退到原配置中首个可用的代理 `select` 组（避开广告过滤、屏蔽及默认直连/拒绝类组，优先匹配包含 `♻️ 自动选择` 或静态节点的组）；仍不存在时回退 `DIRECT`。

配置规则按以下顺序合并：

1. [`proxynexus.js`](proxynexus.js) 按顶部 `TAILSCALE_MODE` 决定前置 Tailscale 规则：`"none"`（默认）不插入任何 Tailscale 规则；`"direct"` 插入 `100.64.0.0/10` / `fd7a:115c:a1e0::/48` / `ts.net` / Tailscale 进程 `DIRECT` 规则；`"ts"` 插入内置 `Tailscale` 出站规则（均置于全部规则最前面）。原嘉信理财直连规则已移除，改为随 `Brokers` 走境外代理。
2. 各服务的静态规则和远程 `RULE-SET` 引用，顺序与 `serviceDefinitions` 一致。
3. 原配置中的规则（`"direct"` / `"ts"` 模式下会按去空白精确去重已注入的 Tailscale 规则）。

[`proxynexus.js`](proxynexus.js) 提供三种 Tailscale 模式，面向不同设备与分发场景：

- **`"none"`（默认｜纯净分享版 & FlClash 0.9.6+ 原生开关）**：不注入任何 Tailscale 节点、DNS 策略、`hosts`、假 IP 过滤或前置规则，也不添加 `tun.route-exclude-address` 与 `DIRECT` 放行规则，仅保留全部服务分流与自动测速（节点筛选仍会顺带排除残留的 `type: tailscale` / `type: mesh.tailscale` 节点）。适合直接作为公开分享链接，或用于已开启 FlClash 0.9.6+ 原生 Tailscale 开关的设备（如小米 17 Pro 配合 `proxynexus-serve` 的 `/s/<TOKEN>/proxynexus.js`）。
- **`"direct"`（外置官方 Tailscale App 兼容模式，`proxynexus-serve` 路径 `/s/<TOKEN>/proxynexus_direct.js`）**：生成 `100.64.0.0/10`、`fd7a:115c:a1e0::/48`、MagicDNS 域名 `ts.net` 以及 Tailscale 进程名（`io.tailscale.ipn.macsys.network-extension`、`IPNExtension`、`Tailscale`、`tailscaled`）的 `DIRECT` 规则，让官方 Tailscale 守护进程流量走直连（不影响浏览器访问网页登录）。当原配置已存在 `tun` 对象时，脚本会向 `tun.route-exclude-address` 合并追加 `100.64.0.0/10` 与 `fd7a:115c:a1e0::/48`（不改变 `tun.enable`）；当已存在 `dns` 对象且 `fake-ip-filter-mode` 未设置或为 `blacklist` 时，会向 `dns.fake-ip-filter` 合并追加 `+.ts.net`。部分 GUI 客户端会在扩展脚本之后以界面全局 TUN/DNS 设置覆盖 `tun` / `dns` 字段，启用 TUN 模式后需在客户端界面确认路由排除并在系统侧实测生效。
- **`"ts"`（内置 `type: tailscale` 出站模式，`proxynexus-serve` 路径 `/s/<TOKEN>/proxynexus_ts.js`）**：专供无法与官方 Tailscale App 共存且无内置原生开关的客户端（如 iPhone Mihomo 客户端）。在保留全部服务分流与测速策略的基础上，非破坏性追加 Mihomo 内置 `type: tailscale` 节点（`name: "Tailscale"`、`hostname: "phone-clash"`、`ephemeral: false`、`udp: true`；顶部预留 `TAILSCALE_AUTH_KEY = ""`，仅非空时才写入 `auth-key`），同时从自动测速与服务测速候选集中排除该节点；从 `tun.route-exclude-address` 中剔除 `100.64.0.0/10` 与 `fd7a:115c:a1e0::/48` 以免 TUN 流量绕过内置出站；并将 `DOMAIN-SUFFIX,ts.net,Tailscale`、`IP-CIDR,100.64.0.0/10,Tailscale,no-resolve` 与 `IP-CIDR6,fd7a:115c:a1e0::/48,Tailscale,no-resolve` 插在全部规则最前面。当 `config.dns` 处于黑名单或默认 `fake-ip-filter-mode` 时，脚本会合并追加 `+.tailscale.com` 与 `+.tailscale.io` 到 `dns.fake-ip-filter`（避免 `tsnet` 的控制面/DERP 域名在 `fake-ip` 模式下解析出 `198.18.x.x` 假 IP）；当 `TAILSCALE_USE_MAGIC_DNS = true`（默认）时，还会确保 `dns.enable = true`、将 `"+.ts.net": "ts://Tailscale"` **置顶插入** `dns.nameserver-policy`（避免订阅自带的 `geosite:private` 等条目因包含 `ts.net` 而抢先拦截发往公网/本地 DNS）并合并 `+.ts.net` 到 `dns.fake-ip-filter`。顶部另保留 `TAILSCALE_HOSTS = {}`（默认留空，可由 `proxynexus-serve` 从本地 `secrets.json` 注入私有 `*.ts.net` 映射），非空时自动开启 `dns.enable`、`dns.use-hosts` 并合并写入顶层 `hosts`：**实机对比表明，在旧版 Mihomo 内核 Android FlClash 上可仅靠置顶 `ts://Tailscale` 正常工作，但 iOS Clash-Client 在去掉 `hosts` 后即便 `+.ts.net` 已置顶仍无法解析 `*.ts.net`，因此访问 Tailscale Serve HTTPS 域名时需保留 `TAILSCALE_HOSTS`（并保持客户端启用 `use-hosts`）**。若客户端既不支持 `ts://Tailscale` 也未配置 `TAILSCALE_HOSTS`，把顶部 `TAILSCALE_USE_MAGIC_DNS` 设为 `false` 即可降级为仅靠 `IP-CIDR` 走内网 IP（如 `http://100.x.x.x:<端口>`）直连。
- **免密钥授权与排错验证（`"ts"` 模式）**：[`proxynexus.js`](proxynexus.js) 默认将 `TAILSCALE_AUTH_KEY` 留空且不包含个人 Tailnet 信息；启用 `"ts"` 模式首次授权时，既可以触发 Tailscale 流量后在客户端 `info` 日志点开登录链接，也可以在本地副本中临时填入一次性 `auth-key`、待 Tailscale 后台上线后清空变量或切回留空版远程脚本（只要 `hostname` 与客户端 `state-dir` 缓存不变即可保持在线，建议同时在 Tailscale 管理后台开启 `Disable key expiry`）。若客户端启用了内置 DNS 界面覆写（如旧版 FlClash 的 DNS 覆写），会覆盖脚本写入的 `fake-ip-filter`，需确认面板侧的 `fake-ip-filter` 同样包含 `+.tailscale.com`、`+.tailscale.io`、`+.ts.net`（且不要把 Mihomo 自身 DNS 监听端口如 `127.0.0.1:7874` 配入上游 `nameserver` / `proxy-server-nameserver`）；若使用 iOS Clash-Client 且仅配置了 `ts://Tailscale` 仍报找不到服务器，需在 `proxynexus-serve` 补齐 `TAILSCALE_HOSTS` 后刷新扩展脚本、重连 VPN 并清空 DNS 缓存。若日志报 `unsupported proxy type: tailscale`，说明该客户端内核编译未包含 Tailscale 支持（需 Mihomo 支持 `with_gvisor` 且未加 `no_tailscale`，例如 iOS Stash 等不支持的客户端需使用默认 `"none"` 模式）。生效后可在手机浏览器访问对应设备 MagicDNS（如 `https://<设备名>.<你的tailnet>.ts.net`）或内网 IP（`http://100.x.x.x:<端口>`），并在目标电脑运行 `tailscale status` 确认设备在线。
- **桌面端（FlClash + T3 Code）跨机直连排障**：桌面端同时使用 FlClash 系统代理、环境变量 `NO_PROXY`、T3 Code 跨机 `t3 pair --tailscale` 纯本地配对，以及 Tailscale DERP 中继降级与公网 IPv6 / 多层 NAT 排障指南见 [T3 Code + Tailscale + Clash/FlClash 跨机直连与排障指南](docs/t3-tailscale-troubleshooting.md)。

- **GCP 落地链式代理与直连出口（[`proxynexus.js`](proxynexus.js) 全模式通用）**：脚本顶部预留中转模板 `GCP_SS_SERVER = ""`、`GCP_SS_PORT = 443`、`GCP_SS_CIPHER = "2022-blake3-aes-128-gcm"`、`GCP_SS_PASSWORD = ""`、`GCP_DIALER_PROXY = ""` 与直连模板 `GCP_REALITY_SERVER = ""`、`GCP_REALITY_PORT = 8443`、`GCP_REALITY_UUID = ""`、`GCP_REALITY_PUBLIC_KEY = ""`、`GCP_REALITY_SHORT_ID = ""`、`GCP_REALITY_SERVERNAME = "dl.google.com"`、`GCP_REALITY_FLOW = "xtls-rprx-vision"`、`GCP_REALITY_FINGERPRINT = "chrome"`（服务端实例规格、防火墙规则与部署备忘见 [GCP 落地节点基本信息与运维备忘](docs/gcp-exit-node-operations.md)）。公开脚本不包含任何真实服务器地址、密码、UUID、PublicKey 或 ShortID：
  - **中转路线（`GCP-Relay`）**：当 `GCP_SS_SERVER` 与 `GCP_SS_PASSWORD` 均非空时注入 `GCP-Relay`（通过 `dialer-proxy` 经 `GCP_Relay` `select` 组中转；默认优先选用筛选美国与日本正常节点的 `GCP_Relay_Auto` `url-test` 组，同时保留 `♻️ 自动选择` 与全部正常单节点方便手动切换）。
  - **直连路线（`GCP-Direct`）**：当 `GCP_REALITY_UUID`、`GCP_REALITY_PUBLIC_KEY`、`GCP_REALITY_SHORT_ID` 均非空且具备可用服务器地址（`GCP_REALITY_SERVER` 非空，或留空时复用 `GCP_SS_SERVER`）时注入 VLESS-Reality 节点 `GCP-Direct`。
  - **自动择优与按服务容灾**：两路同时启用时生成 `GCP_Exit_Auto`（`url-test` 每 `120` 秒用 `https://www.gstatic.com/generate_204` 对比 `GCP-Direct` 与 `GCP-Relay`，切换容差 `100ms`）与 `GCP_Exit`（`select` 在 `GCP_Exit_Auto` / `GCP-Direct` / `GCP-Relay` 间切换）；`ChatGPT_GCP`、`Google_GCP`、`Claude_GCP`、`Muse_GCP` 四个 `type: fallback` 容灾组（`interval: 120`、`lazy: true`）优先走 `GCP_Exit`（单路启用时直指该路节点），探测失效时自动切回对应 `ChatGPT_Auto`、`Google_Auto`、`Claude_Auto`、`Meta_Auto`。YouTube 视频流量（`YouTube_Auto` / `youtube.mrs`）位于 AI 与 Google 规则之前，不会经过 GCP 出口。
- **Mac Mini 本地凭据合并与分发（`proxynexus-serve`）**：日常多设备拉取扩展脚本时，可通过 Mac Mini 上独立运行的本地服务将私有凭据文件（`~/.config/proxynexus/secrets.json`）与本仓库 [`proxynexus.js`](proxynexus.js) 留空模板合并后按路由分发（详见 [Mac Mini 本地凭据合并与分发服务说明](docs/proxynexus-serve.md)）：
  - `/s/<AUTH_TOKEN>/proxynexus.js`：`TAILSCALE_MODE = "none"`（小米 17 Pro 等 FlClash 0.9.6+ 原生开关设备）；
  - `/s/<AUTH_TOKEN>/proxynexus_direct.js`：`TAILSCALE_MODE = "direct"`（Mac / Windows 配合官方 Tailscale 客户端）；
  - `/s/<AUTH_TOKEN>/proxynexus_ts.js`：`TAILSCALE_MODE = "ts"`（iPhone 等需脚本内置 Tailscale 节点与 `TAILSCALE_HOSTS` 的设备）。
  - 旧路由 `override_desktop.js`、`override_mobile.js`、`override_mobile_native.js` 仍保留作为向后兼容别名。

当原配置未提供 `sniffer` 或 `sniffer.enable` 不为 `true` 时，脚本会默认写入启用配置（开启 `force-dns-mapping`、`parse-pure-ip`、`override-destination`，嗅探 HTTP `80`/`8080-8880`、TLS `443`/`8443` 与 QUIC `443`/`8443`，并在 `skip-domain` 中保留 `Mijia Cloud` 与 `+.push.apple.com`）；若原配置已启用 `sniffer`，则保持原配置不变。部分客户端界面覆写可能会覆盖 `sniffer` 字段，生效情况需以客户端日志为准。

当原配置保留的策略组 `url` 或 `proxy-providers` 的 `health-check.url` 使用明文 `http://www.gstatic.com/generate_204`、`http://gstatic.com/generate_204` 或 `http://cp.cloudflare.com/generate_204` 时，脚本会自动将其升级为对应的 `https://` 地址，以避免 Mihomo 开启统一延迟（同一连接连续两次 `HEAD` 请求）时因明文测速被劫持或连接提前关闭而报错弹窗；其余策略组参数与非目标 HTTP 地址不做改写（其中自带的 `♻️ 自动选择` 会同步按统一规则过滤静态节点名单），脚本也仍不展开 `proxy-providers`。

未启用 GCP 出口时，Google 的 `google-gemini.mrs` 与 `google.mrs` 均指向 `Google_Auto`；启用 GCP 出口后，仅 OpenAI/ChatGPT、Anthropic/Claude、Gemini/Antigravity、Google 搜索/账号登录/GMS/Google One 核心域名与 `muse.ai` 分别切入各自 `*_GCP` 自动容灾组，其余 `google.mrs`（含 Drive 等大流量）与 Meta 旗下大流量仍留给 `Google_Auto` 与 `Meta_Auto`，且 `YouTube_Auto` 始终优先命中机场节点。X、Twitter 与 Grok 的静态规则和三个远程规则集都指向 `SpaceX_Auto`，所以 `grok.x.com` 与 `x.com` 的规则匹配顺序不会把它们分到不同组。

## 节点筛选边界

- 脚本只从 `config.proxies` 读取静态节点，不展开 `proxy-providers`。
- 地区、运营商和倍率都根据节点名称判断，不检查节点的真实出口 IP 或机场计费信息。
- 没有倍率标记的节点暂按 `1.0` 倍处理。
- 无论订阅是否自带“♻️ 自动选择”，普通自动组均统一按名称排除机场信息、纯 IPv6/V6（放行明确标注 `双栈`/`dual-stack` 的双栈节点）、`无痕`/`宽频`/`边缘` 标签、纯联通及超过 `3.0` 倍的节点（保留移动/电信/三网优化、香港等地区及 `VIP6专属` 等正常编号节点，不限制地区；自带“♻️ 自动选择”时改造其静态节点名单并保留原组位置与测速参数，不展开 `proxy-providers`）；所有服务专用组在此基础上还会排除指定地区（因此全部服务组均排除纯 IPv6/V6、无痕/宽频/边缘、纯联通、指定地区和超过 `3.0` 倍的节点）。AI 候选额外排除香港；Meta AI（含 Muse 域名）只保留美国和新加坡标记节点；Google 在自带“♻️ 自动选择”的订阅中只保留美国标记节点，其余订阅保留美国、日本、新加坡、台湾标记节点；APNs 使用美国、日本、新加坡、香港标记节点；X/Grok 共用 AI 候选；富途牛牛/老虎证券/嘉信理财（`Brokers`）仅使用香港与新加坡标记节点（`Brokers_HK` 与 `Brokers_SG` 为 `type: fallback` 故障转移组并维持上述排除规则；同时 `Brokers` 手动选择列表末尾额外放开名称含 `宽频` 的港/新节点供单选应急备选，仍排除 `无痕`、`边缘`、纯 `IPv6/V6`、纯联通与高倍率节点）。
- 若某服务筛选后没有候选节点，该服务组会使用 `REJECT`，不会自动放宽筛选条件。

## 修改脚本时

- 新增或调整服务时，检查 `serviceDefinitions` 中的组名、测速地址、候选集、静态兜底域名和 `ruleSets` 是否一致。
- 静态域名写在 `rules`；只有上游存在合适规则文件时才添加 `ruleSets`。
- 修改 `RULE_PROVIDER_BASE_URL` 会影响所有远程规则集；修改单项 `file` 只影响该项对应的远程文件。
- 修改完成后，在目标客户端检查生成的 `rule-providers`、实际命中的规则及连接出口。

## iPhone（`Clash-Client`）去开屏模块备忘

2026-12-23 实测确认：iOS `Clash-Client`（ProjectClash）支持直接从 URL 导入 `.sgmodule` 与 `.srmodule` 模块（其余手机与电脑端均使用 FlClash）。

- **当前选用（专注去开屏、不乱改 B 站等 App 界面选项）**：[`Walvez/surge-startup-ads`](https://github.com/Walvez/surge-startup-ads)（自动同步墨鱼 [`ddgksf2013/ddgksf2013`](https://github.com/ddgksf2013/ddgksf2013) 上游 `StartUpAds.conf`）
  ```text
  https://raw.githubusercontent.com/Walvez/surge-startup-ads/main/dist/StartUpAds_Selected.sgmodule
  ```
- **备选仓库（按需单 App 补充）**：
  - [`fmz200/wool_scripts`](https://github.com/fmz200/wool_scripts)：实测 `Shadowrocket/module/blockAds.srmodule` 与 `Surge/module/blockAds.module` 均可导入 `Clash-Client`，但全量包去广告范围过宽（会改写部分 App 界面），故未启用全量包；仅在个别 App 需补充时从 `Shadowrocket/module/split/` 或 `Surge/module/split/` 按需单选。
  - [`your98k/Rule-Hub`](https://github.com/your98k/Rule-Hub)：Stash 3.7+ 覆写合集（`.stoverride`，如非 Stash 客户端可能不兼容带参数语法）。
- **已验证不可用**：`ddgksf2013/Modules` 经 GitHub API 核查返回 `404 Not Found`。
- **使用提醒**：启用去开屏模块需在客户端开启并信任 MITM 根证书；导入后划掉目标 App 重开生效；若银行/政务等 App 异常，需在 MITM 中排除对应域名。

## 上游资料

- [MetaCubeX meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat/tree/meta/geo/geosite)
- [Mihomo rule-provider 配置说明](https://github.com/MetaCubeX/Meta-Docs/blob/main/docs/config/rule-providers/index.md)
