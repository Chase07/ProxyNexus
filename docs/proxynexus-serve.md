# Mac Mini 本地凭据合并与分发服务说明（`proxynexus-serve`）

本文记录 Mac Mini 上配合 ProxyNexus 使用的本地覆写合并服务架构、文件位置及当前接入状态，便于后续维护或新增配置字段时核对。

> 安全约定：本文仅记录公开架构、文件路径与允许注入的键名清单，不包含任何 `AUTH_TOKEN`、Tailscale 内网 IP、服务器公网 IP、Shadowsocks-2022 密码、Reality 密钥或个人凭据。

---

## 一、Mac Mini 端文件与运行结构

ProxyNexus 公开仓库中的 [`proxynexus.js`](../proxynexus.js) 始终保持留空模板（默认 `TAILSCALE_MODE = "none"`）；各设备拉取扩展脚本时，实际由 Mac Mini 上的独立本地服务按路由注入对应的 `TAILSCALE_MODE` 与私有配置后返回：

| 组件 | Mac Mini 路径 | 说明 |
| --- | --- | --- |
| 分发服务脚本 | `~/Services/proxynexus-serve/server.js` | Node.js HTTP 服务，默认端口 `18080`，监听本机 `127.0.0.1` 与本机 Tailscale IPv4（`100.64.0.0/10`） |
| 私有凭据文件 | `~/.config/proxynexus/secrets.json` | 仅本机用户可读写（`0600`），存放 `AUTH_TOKEN` 及要注入模板顶部的各变量值 |
| LaunchAgent 配置 | `~/Library/LaunchAgents/com.proxynexus.serve.plist` | 开机/登录后自动拉起 `proxynexus-serve`（支持环境变量覆盖端口、仓库目录、secrets 路径等） |
| 模板仓库目录 | `ProxyNexus` 仓库根目录（默认 `~/Library/AgentWorkspace/Projects/ProxyNexus`） | 读取统一的 [`proxynexus.js`](../proxynexus.js) 模板 |

---

## 二、请求处理与合并机制

1. **访问路由**：设备通过 `http://<Tailscale_IP或127.0.0.1>:18080/s/<AUTH_TOKEN>/<proxynexus.js|proxynexus_direct.js|proxynexus_ts.js>` 发起 `GET` 请求；服务使用恒定时间比对校验 `AUTH_TOKEN`。三个路由均读取同一份 [`proxynexus.js`](../proxynexus.js) 模板，并由路由自动决定 `TAILSCALE_MODE`：
   - `proxynexus.js` → `TAILSCALE_MODE = "none"`（小米 17 Pro 等 FlClash 0.9.6+ 原生开关设备）；
   - `proxynexus_direct.js` → `TAILSCALE_MODE = "direct"`（Mac / Windows 电脑配合官方 Tailscale 客户端）；
   - `proxynexus_ts.js` → `TAILSCALE_MODE = "ts"`（iPhone 等需内置 `type: tailscale` 节点与 `TAILSCALE_HOSTS` 的设备）。
   - 向后兼容别名：`override_mobile_native.js`（`"none"`）、`override_desktop.js`（`"direct"`）、`override_mobile.js`（`"ts"`）。
2. **模板同步**：鉴权通过后，服务会先执行 `git -C <repoDir> pull --ff-only origin main`（默认 `5000ms` 超时、`10000ms` 冷却时间）；若拉取失败（例如离线或工作区与远端有分歧），会记录告警并**回退读取本地仓库副本**。
3. **白名单变量注入**：仅允许 `SCRIPT_ALLOWED_KEYS` 中声明的键名覆盖模板顶部的 `const <KEY> = ...;` 声明（逐行精确匹配 1 次，缺失或重复匹配会报错返回 `500`）。
4. **语法校验与响应**：注入后使用 `vm.Script` 做语法校验，通过后以 `Cache-Control: no-store` 返回最终脚本。
5. **OpenClash YAML 订阅聚合路由（`/sub/<SUB_AUTH_TOKEN>/<profile>.yaml`）**：
   - OpenClash 订阅列表仅接受 Clash / Mihomo YAML，无法直接消费 JS 扩展脚本 URL；因此新增 `/sub/<SUB_AUTH_TOKEN>/<profile>.yaml`（可选 `?refresh=1` 强制跳过缓存刷新上游）。
   - 使用独立于 `AUTH_TOKEN` 的 `SUB_AUTH_TOKEN`（未配置时默认 fail-closed 返回 `503`，不匹配返回 `404`），并内置每 IP 限流（默认每分钟 30 次，超限返回 `429`）。
   - 拉取 `secrets.json` 中 `SUBSCRIPTIONS.<profile>` 配置的上游 Clash YAML（默认超时 `15s`、上限 `10MB`），使用 macOS 自带 `/usr/bin/ruby`（`YAML.safe_load` / `YAML.dump`）解析与序列化，在隔离 `vm` 上下文中执行单一核心脚本 [`proxynexus.js`](../proxynexus.js)（默认 `TAILSCALE_MODE = "none"`，注入服务端既有 `GCP_*` 凭据）。
   - 上游缓存默认 `60s`（`cacheTtlSeconds` 可配置，支持 `?refresh=1` 立即穿透）；若上游临时失败且存在匹配 URL 的已缓存配置，会回退使用上次有效上游配置并返回 `X-ProxyNexus-Upstream-Cache: stale`；无缓存或非 Clash YAML（如 base64）则返回脱敏的 `502 Bad Gateway`。
   - 响应返回 `Content-Type: application/yaml; charset=utf-8`、`Cache-Control: no-store`、`profile-update-interval` 并透传安全的 `subscription-userinfo` 响应头；日志仅记录 `/sub/<redacted>/<profile>.yaml`、状态码、缓存状态与耗时，不记录 token、上游 URL 或节点凭据。

---

## 三、当前已支持的 `secrets.json` 字段

截至 `2026-12-23`，`~/Services/proxynexus-serve/server.js` 允许注入以下字段：

| 适用路由 | 允许注入的键名 | 说明 |
| --- | --- | --- |
| 全部 `/s/` 与 `/sub/` 路由 | `GCP_SS_SERVER`、`GCP_SS_PASSWORD` | **必填**（为空或占位符时服务返回 `503`） |
| 全部路由 | `GCP_SS_PORT`、`GCP_SS_CIPHER`、`GCP_DIALER_PROXY` | 可选，用于覆盖默认端口 `443`、加密方式或自定义前置组 |
| 全部路由 | `GCP_REALITY_UUID`、`GCP_REALITY_PUBLIC_KEY`、`GCP_REALITY_SHORT_ID` | 可选（用于开启 `GCP-Direct`；三者需同时填写，任一为占位符或仅填部分时服务返回 `503`） |
| 全部路由 | `GCP_REALITY_SERVER`、`GCP_REALITY_PORT`、`GCP_REALITY_SERVERNAME`、`GCP_REALITY_FLOW`、`GCP_REALITY_FINGERPRINT` | 可选；`GCP_REALITY_SERVER` 留空或省略时模板自动复用 `GCP_SS_SERVER`，其余默认分别为 `8443`、`dl.google.com`、`xtls-rprx-vision`、`chrome` |
| 全部路由（由路由或 profile 决定） | `TAILSCALE_MODE` | `/s/` 由访问路径自动注入：`/s/.../proxynexus.js` 为 `"none"`、`proxynexus_direct.js` 为 `"direct"`、`proxynexus_ts.js` 为 `"ts"`；`/sub/` 默认 `"none"` |
| 内置节点路由（`proxynexus_ts.js` / 兼容别名 `override_mobile.js`） | `TAILSCALE_HOSTNAME`、`TAILSCALE_AUTH_KEY`、`TAILSCALE_USE_MAGIC_DNS`、`TAILSCALE_HOSTS` | 可选，控制内置 `type: tailscale` 出站参数与静态 `hosts` 映射（iOS `Clash-Client` 需配合 `TAILSCALE_HOSTS` 将 `*.ts.net` 直接映射至对应 Tailnet IP） |
| 仅 `/sub/` YAML 订阅路由 | `SUB_AUTH_TOKEN`、`SUBSCRIPTIONS` | **启用 `/sub/` 时必填**；`SUB_AUTH_TOKEN` 独立于 `AUTH_TOKEN`（≥16 位），`SUBSCRIPTIONS` 为 `{ "<profile>": { "url": "https://...", "tailscaleMode": "none", "cacheTtlSeconds": 60, "updateIntervalHours": 24, "userAgent": "..." } }`（也可简写为 `"<profile>": "https://..."`） |

---

## 四、Reality（`GCP-Direct`）接入状态

1. **GCP 服务端已完成**：`gcp-exit-node` 上已部署并启动 `sing-box`（VLESS + `xtls-rprx-vision` + Reality，监听 `0.0.0.0:8443` TCP，防火墙 `allow-ss-exit` 已放行 `tcp:8443`），详见 [GCP 落地节点基本信息与运维备忘](gcp-exit-node-operations.md#五直连入口部署sing-boxvless--vision--reality端口-8443)。
2. **模板脚本已接入**：[`proxynexus.js`](../proxynexus.js) 已内置 `GCP_REALITY_*` 留空常量、`GCP-Direct` 节点、`GCP_Exit_Auto` / `GCP_Exit` 与 `GCP_Relay_Auto`。
3. **本地合并服务已放行**：`~/Services/proxynexus-serve/server.js` 的 `SCRIPT_ALLOWED_KEYS` 与 `buildInjectedVariables()` 已支持校验并注入 `GCP_REALITY_*`。
4. **本地私有配置写入方式**：只需在 `~/.config/proxynexus/secrets.json` 中补齐 `"GCP_REALITY_UUID"`、`"GCP_REALITY_PUBLIC_KEY"`、`"GCP_REALITY_SHORT_ID"`（与现有 `GCP_SS_SERVER` 同机时可省略 `GCP_REALITY_SERVER`，日后独立部署时再额外指定），即可在各设备客户端刷新覆写脚本使用。

---

## 五、移动端 Tailscale DNS 适配与 `TAILSCALE_HOSTS` 保留原因

2026-12-07 对 Android（FlClash）与 iOS（ProjectClash / Clash-Client）进行了实机与运行配置对照排查，结论如下：

1. **为什么 `"+.ts.net": "ts://Tailscale"` 必须置顶在 `dns.nameserver-policy` 第一项**：
   - 上游 `geosite:private` 列表收录了 `ts.net`，而机场订阅常带有 `geosite:cn,apple,category-games@cn,private` 策略指向国内公共/系统 DNS（如 `119.29.29.29`、`223.5.5.5`、`system`）。
   - 内核按顺序遍历 `nameserver-policy`；原先把 `"+.ts.net"` 拼在原策略之后时，查询 `*.ts.net` 会被 `geosite:private` 抢先截胡并向公网 DNS 发起无效解析。现已在 [`proxynexus.js`](../proxynexus.js) 的 `"ts"` 模式中改为置顶插入。
2. **为什么仍需保留 `TAILSCALE_HOSTS`（不可仅靠置顶 `ts://Tailscale`）**：
   - 实机对照验证显示：去掉 `hosts` 后，即使运行时配置里的 `nameserver-policy` 已将 `"+.ts.net": "ts://Tailscale"` 放在首行，**Android FlClash 可正常访问，但 iOS Clash-Client 仍无法解析私有 `*.ts.net` 域名**（恢复 `TAILSCALE_HOSTS` 后 iOS Safari / Chrome 即刻恢复访问）。
   - 由于 `hosts` 在 Mihomo DNS 中间件中的优先级高于 `fake-ip` 与 `nameserver-policy`，通过 `TAILSCALE_HOSTS` 注入静态映射后，手机端可直接获得目标节点的 Tailnet IPv4，并继续由前置规则 `DOMAIN-SUFFIX,ts.net,Tailscale` 经内置 `Tailscale` 隧道建连，兼容 `Tailscale Serve` HTTPS 域名校验与服务端 `Host` 白名单，同时不向公开仓库暴露个人域名或内网 IP。
3. **本地配置与客户端刷新要点**：
   - 在本机 `~/.config/proxynexus/secrets.json` 补充形如 `"TAILSCALE_HOSTS": { "<设备名>.<你的tailnet>.ts.net": "<100.x.x.x>" }` 的映射即可（`server.js` 会校验非空与非占位符）。
   - 客户端更新配置后，确认 `dns.use-hosts` 保持开启，重连一次 VPN 并执行一次「清空 DNS 缓存」使映射立即生效。

---

## 六、OpenWrt / OpenClash（F50 / MU300）公网 HTTPS 接入方案

由于 F50 不加入 Tailnet 且不安装 Tailscale，`/sub/<SUB_AUTH_TOKEN>/f50.yaml` 需要通过互联网可达的 HTTPS 入口提供（切勿直接裸露 HTTP 端口或把 token 写入公开仓库）：

1. **方案 A（推荐｜最小改动）：Tailscale Funnel 仅暴露 `/sub` 子路径**
   - 在 Mac Mini 完成 `~/.config/proxynexus/secrets.json` 配置（补齐 `SUB_AUTH_TOKEN` 与 `SUBSCRIPTIONS.f50`）并在 Tailscale 管理后台启用 Funnel 权限后，执行：
     ```bash
     tailscale funnel --bg --https=8443 --set-path=/sub http://127.0.0.1:18080/sub
     ```
   - 仅将 `https://<你的tailnet主机名>:8443/sub` 暴露至公网，现有的 `/s/<AUTH_TOKEN>/...` JS 路由与 `3773` / `8765` 端口仍保持 `tailnet only`。
   - OpenClash 订阅 URL 填：`https://<你的tailnet主机名>:8443/sub/<SUB_AUTH_TOKEN>/f50.yaml`（需立即绕过缓存时可加 `?refresh=1`）。
2. **方案 B：Cloudflare Tunnel（`cloudflared`）**
   - 当前 Mac Mini 未安装 `cloudflared`；若已有自有域名与 Cloudflare 账号，可安装后仅将 `https://sub.<你的域名>/sub` 指向 `http://127.0.0.1:18080/sub`。
3. **方案 C：独立云主机 / VPS 部署**
   - 若不希望依赖家中 Mac Mini 常开，可将 `proxynexus.js` 与 YAML 聚合服务部署至公网 VPS（前置 Caddy/Nginx 提供 HTTPS）。

---

## 七、F50 / MU300（OpenWrt + OpenClash）实机接入与排障记录（2026-12-23）

本节记录普通中兴 F50 / MU300（OpenWrt `25.12.6` + OpenClash / Mihomo，不安装 Tailscale）接入 `/sub/<SUB_AUTH_TOKEN>/f50.yaml` 的完整实测结论，便于后续复盘与排查。两台 F50（双系统 OpenWrt 与原厂 Android + UFI-Tools + `box_for_root`）的完整对比与配置档案见 [`f50-devices-notes.md`](f50-devices-notes.md)：

### 1. 静态覆写方案回退
- 早期临时部署在 F50 本地的 `openclash_custom_overwrite.sh`（QuickJS + Ruby + 空 GCP JSON）已从备份恢复并清理（原备份目录保留在 `/root/mu300-proxynexus-backup-20261223/`），并卸载了本轮安装的 QuickJS 与相关 Ruby 依赖包。
- 回退原因：该本地钩子以空 GCP JSON 二次运行 `proxynexus.js` 时会过滤掉服务端已生成的 `GCP_Exit` / `Google_GCP` / `ChatGPT_GCP` / `Claude_GCP` / `Muse_GCP` / `GCP_Relay` 策略组。

### 2. Tailscale Funnel 与蜂窝直连 TLS EOF 排查
- Mac Mini 已启用 `tailscale funnel --bg --https=8443 --set-path=/sub http://127.0.0.1:18080/sub`；仅 `:8443/sub` 为 `Funnel on`，`443`、`8765` 与 `/s/` 路由保持 `tailnet only`。
- **现象与定位**：
  - Mac 侧 `--noproxy '*'` 访问 Funnel 全部 4 个公网 IPv4 与 IPv6 的 `:8443` 均完成 TLS 1.2/1.3 握手（Let's Encrypt ECDSA P-256 证书，返回 `HTTP 404`）。
  - F50 广电蜂窝直连 4 个公网 IPv4（`curl --resolve <FQDN>:8443:<IP>`）均在发出 TLS `ClientHello` 后报 `ssl_handshake returned: (-0x7280) SSL - The connection indicated an EOF`（`curl 35`），IPv6 在 `1 ms` 内直接连接失败（`curl 7`）；`curl -k` 与 `--tlsv1.2 --http1.1` 同样复现，普通公网 HTTPS 控制站点正常。
  - 判断为蜂窝直连链路对 `*.ts.net` / Funnel `8443` 的干预，而非单个边缘 IP、证书或密码套件故障。

### 3. 最终落地路径（0 元免域名：引导上传 + 透明代理自更新）
由于暂不购置域名启用 Cloudflare Tunnel，采用 **「一次性手动上传引导 + Funnel 经 OpenClash 透明代理自更新」**：
1. 在 Mac Mini 本机导出首份 `云-Mini.yaml`（`184,681` 字节 / `180.4 KB`，含 `31` 个代理组、`19` 个 `rule-providers`，顶部为 `GCP_Exit` 等 GCP 组）并手动上传至 F50 OpenClash，重启后 Mihomo `-t` 校验通过、进程 `-f` 切换为 `云-Mini.yaml`（传完后已删除 Mac `~/Downloads/云-Mini.yaml`）。
2. 在 OpenClash 开启 `router_self_proxy=1`、`enable_redirect_dns=1` 的情况下（源 YAML 无显式 `ts.net` / `private` 的 `DIRECT` 规则，UCI `common_ports` 不含 `8443`），从 F50 不带 `-x` 请求 Funnel 根路径返回 `http=404 err=`（`exit 0`），验证透明转发可绕开 `curl 35 EOF`。
3. OpenClash 本机 HTTP 端口 `7890` 无凭据请求返回 `407` + `Proxy-Authenticate`，系 UCI 运行态注入的入站认证（源 `云-Mini.yaml` 顶层无 `authentication`），不影响透明转发。
4. 在「配置订阅」中添加 `云-Mini-Remote`（填写 Funnel 订阅 URL，关闭在线订阅转换）后实测更新成功，`subscription-userinfo` 流量与到期信息透传正常；手动上传的 `云-Mini.yaml` 保留作离线应急兜底。

### 4. 踩坑备忘
- **导出了 `0.0 KB` 文件**：`curl` 命令若未替换 `<SUB_AUTH_TOKEN>` 占位符，会保存 `14` 字节的 `404 Not Found` 文本。
- **`curl 3` URL 格式错误**：OpenClash `address` 字段开头若多出双引号会导致 `curl 3`。
- **上传后未见新代理组**：需重启/切换配置，确认 Mihomo 进程 `-f` 参数已从旧配置切换至新文件。
- **插件日志慢 5 小时**：F50 系统时区校正为北京时间 `CST-8` 后，OpenClash Shell 日志与 Mihomo 内核日志时间一致。
- **更新按钮反馈差异**：「配置订阅」页的「更新」会触发后台拉取但页面无明显提示；在「配置管理」页点击 `↻` 图标可直观刷新文件大小、更新时间与 `subscription-userinfo`。

### 5. 令牌轮换与最终验收
- `2026-12-23` 已在 Mac Mini 原地轮换 `SUB_AUTH_TOKEN`（保持 `secrets.json` 权限 `0600`，无需重启 `proxynexus-serve`）；验证新令牌返回 `status=200`、旧令牌立即返回 `status=404`（`auth_mismatch`）。
- F50 `云-Mini-Remote` 换用新令牌后连续两次更新均成功（`proxynexus-serve.log` 记录北京时间 `14:02:15` `status=200 git=ok cache=miss ms=2241` 与 `14:02:22` `status=200 git=cooldown cache=hit ms=109`）。
- 本次未重置机场上游订阅链接。
- **未验证边界**：未通过 `logread` 确认 Funnel 透明请求具体命中哪个策略组名称；未部署 Cloudflare Tunnel / VPS 备选公网入口。
