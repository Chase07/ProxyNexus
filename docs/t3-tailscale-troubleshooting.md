# T3 Code + Tailscale + Clash/FlClash 跨机直连与排障指南

本文记录在 Windows 与 macOS 之间使用官方 Tailscale App、FlClash（Mihomo 内核）和 T3 Code 进行跨机互连时遇到的典型故障原因、系统代理绕过要点及纯本地直连配对流程。

> 注：本文仅包含通用原理与排查方法，不包含个人 Tailnet 域名、真实内网 IP 或任何账号凭据。

---

## 一、排障分层模型（从底向上）

当 T3 Code 桌面端提示远程设备“正在重新连接 / 没有响应”时，按以下 4 层逐层定位，避免把鉴权或系统代理问题误判为 Tailscale 不通：

### 1. Tailscale 隧道层
- **症状**：桌面托盘图标可能看似正常，或远程端完全无响应，但命令侧实际已停。
- **检查**：
  ```bash
  tailscale status
  tailscale ping <peer-hostname>
  tailscale serve status
  ```
- **常见情况**：
  - `tailscale status` 返回 `Tailscale is stopped.`（服务进程在跑但隧道已断开），需在托盘点击 Connect 或执行 `tailscale up`。
  - 确认目标设备在线且尽量为 `active; direct`（直连）或稳定的 DERP 中继。
  - 若使用 `https://<设备名>.<tailnet>.ts.net/`，目标机器需已通过 `tailscale serve` 将 `/` 转发到 `http://127.0.0.1:3773`。

### 2. 端口与服务监听层
- **检查**：从本机**绕过代理**直接探活目标机器：
  ```bash
  curl.exe -v --noproxy '*' http://100.x.x.x:3773/.well-known/t3/environment
  curl.exe -v --noproxy '*' https://<设备名>.<tailnet>.ts.net/.well-known/t3/environment
  ```
- 若返回 `HTTP 200` 且包含目标 `environmentId`，说明 Tailscale 隧道、端口监听与 `tailscale serve` 均正常。

### 3. 系统代理与环境变量绕过层（FlClash）
即使 [`proxynexus.js`](../proxynexus.js)（`TAILSCALE_MODE = "direct"`，即 `proxynexus_direct.js`）中配置了 `tailscaleDirectRules`（`100.64.0.0/10`、`fd7a:115c:a1e0::/48`、`DOMAIN-SUFFIX,ts.net` 均 `DIRECT`），如果系统代理层没有绕过，流量仍会**先进入 `127.0.0.1:7890`**，再由 Mihomo 吐回直连。一旦遇到 FlClash 重载、切配置、代理连接超时或 DNS/Fake-IP 异常，长连接（尤其是 WebSocket）就会超时断连。

**必须区分两套代理入口：**

1. **客户端系统代理绕过列表（Bypass / `ProxyOverride`）**
   - **一定要在 FlClash 客户端界面（设置 → 系统代理 → 绕过列表）中添加**，不要只改操作系统注册表或系统网络设置——FlClash 在重启或重新开关“系统代理”时，会用自身保存的 `bypassDomain` 覆写系统 `ProxyOverride`。
   - **Windows `ProxyOverride` 语法限制**：不支持 `100.64.0.0/10` CIDR 写法，也不建议写宽泛的 `100.*`（会误放行 `100.0.0.0/8` 公网 IP）。应添加 `*.ts.net` 以及 `100.100.100.100` 和各台 Tailscale 设备的精确 IP。
   - **macOS**：可在 FlClash 绕过列表中添加 `*.ts.net` 与 `100.64.0.0/10`（或各设备精确 IP）。

2. **环境变量代理（`HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY`）**
   - 若本机同时设置了 `HTTP_PROXY`、`HTTPS_PROXY` 及 `NODE_USE_ENV_PROXY=1`，Electron / Node.js 应用（含 T3 Code）和 `curl` 会优先读取它们。
   - **实测兼容性踩坑（Windows Node.js `24.16.0` + `NODE_USE_ENV_PROXY=1`）**：
     - `curl.exe` 支持 `NO_PROXY` 中的 `100.64.0.0/10` CIDR；
     - **Node.js 24 内置环境代理既不支持 `NO_PROXY` 中的 CIDR（`100.64.0.0/10`），也不支持 IP 通配符（`100.x.*`）**，只识别域名后缀（如 `.ts.net`）和**精确 IP**。
   - 因此 `NO_PROXY` 应同时包含：`.ts.net`、`100.64.0.0/10`、`fd7a:115c:a1e0::/48` 以及各设备精确 IP（修改用户环境变量后需完全重启已打开的 T3 Code 和终端才会生效）。

### 4. T3 鉴权与配对方式层（最隐蔽的断连原因）
**核心结论：如果环境条目最初是通过 T3 Connect 账号体系接入的，关掉 T3 Connect 后重连会失败。**

- **现象**：平时令牌在缓存有效期内看似正常；但只要**重启 T3 软件**或**本地令牌缓存过期**（`connection.remote_token_cache: "miss"`），客户端虽然已经测通 Tailscale 直连地址（`200 OK`），仍会执行 `exchangeDpopToken`，去请求 `relay.t3.codes` 以及对方机器的 `https://prod-*.t3coderelay.com/.well-known/t3/environment`。
- **结果**：一旦两边关闭了 T3 Connect，`*.t3coderelay.com` 隧道不可达，连接就会卡死在 `exchangeDpopToken`（日志报 `HttpClientError: Transport error`），表现为“即使 Tailscale 是通的，T3 依然连不上”。

---

## 二、彻底脱离 T3 Connect 的纯 Tailscale 直连配对步骤

若希望关闭 T3 Connect 后两边重启依然能稳定直连，必须用本地配对取代云端账号接入的旧条目（双向互连需各自配对一次）。

> 注意：切换或关闭服务时请确保当前没有正在运行的 Agent 任务，避免中断执行中的 turn。

### 1. 确保被连接端监听并可由 Tailscale 访问
- 若需通过 Tailscale HTTPS 域名（推荐）配对，目标端需正常运行 Tailscale 且支持 `tailscale serve`；若同时需要局域网端口访问，可运行：
  ```bash
  t3 up --lan
  ```
- Windows 上如 `t3` 未加入当前终端 `PATH`，使用完整路径 `C:\Users\<用户名>\.t3\bin\t3.cmd`。

### 2. 在“被连接端”生成 Tailscale 配对凭证
```bash
t3 pair --tailscale --ttl 15m
```
（也可在被连接端 T3 Code 的 **Settings → Connections** 中生成配对码/配对链接。）

### 3. 在“发起端”移除旧条目并重新配对
1. 在发起端 T3 Code 中，**先移除/忘记**之前通过 T3 Connect 账号接入的旧远程环境条目（否则旧条目仍会走云端换令牌逻辑）。
2. 通过刚生成的 `t3code://pair...` 链接（或在添加远程环境界面填入目标端 `https://<设备名>.<tailnet>.ts.net/` 或 `http://100.x.x.x:3773/` 与配对码）完成本地配对。
3. 如需反向连接（例如 Mac 连 Windows、Windows 连 Mac），对调角色重复步骤 2～3。

### 4. 关闭 T3 Connect 并重启验证
两端均确认新配对可用后，关闭两端 T3 Connect（或在 Settings 中关闭）：
```bash
t3 up --no-connect
```
随后重启两端 T3 Code，确认无需联网中继即可直接恢复在线。

---

## 三、快速日志与连接核查命令

### 检查 T3 日志中的连接报错与 RPC 状态
Windows 默认日志位于 `%USERPROFILE%\.t3\userdata\logs\server.trace.ndjson`（读取时注意过滤/脱敏任何 token 字段）：
- 关注 `ConnectionDriver.connect`、`relay.connection.attempt`、`exchangeDpopToken`：
  - 若看到 `prod-*.t3coderelay.com` 报 `Transport error`，说明连接条目仍依赖 T3 Connect 换令牌。
- 关注 `EnvironmentRpc.request`：
  - 正常连接后可看到目标 `environment.id` 持续产生 `server.reportClientActivity`、`projects.readFile` 等记录。

### 检查实际 TCP 连接去向
- **Windows**：
  ```powershell
  netstat -ano | findstr "3773 7890"
  ```
  - 通过 `t3 pair --tailscale` 连上后，可见 T3 Code 进程直接与对方 Tailscale IP 的 `443`（Tailscale Serve HTTPS）或 `3773` 建立 `ESTABLISHED` 连接，而不是全部挂在 `127.0.0.1:7890` 上。
- **验证 Windows 当前系统代理绕过与环境变量**：
  ```powershell
  [Environment]::GetEnvironmentVariable('NO_PROXY', 'User')
  (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings').ProxyOverride
  $wp = [System.Net.WebRequest]::GetSystemWebProxy()
  $wp.IsBypassed([Uri]'https://<设备名>.<tailnet>.ts.net/')
  ```

---

## 四、Tailscale 无法 P2P 直连（被迫走 DERP 中继）与公网 IPv6 排查

当某端处于多层 NAT（如二级路由 + 运营商 CGNAT）之后、原本依赖公网 IPv6 打洞直连，却突然退化为 `relay "hkg"` / `"sfo"` 等 DERP 中继（延迟升高至 100ms+）时，按以下步骤区分**本机系统/代理屏蔽**与**上游路由器未下发 IPv6**。

### 1. 核对两端 `Endpoints` 与 `netcheck` 状态
```bash
tailscale status --json
tailscale netcheck
tailscale debug netmap
```
- 重点查看 `Self` 与目标节点（以及同网段其他在线设备）的 `Endpoints` / `Addrs`：
  - 若同网段多台设备均**没有任何公网 IPv6 Endpoint**，只上报内网 IPv4（`:41641`）和多个变化的公网 CGNAT 端口，优先怀疑**上游路由未下发 IPv6**，而非单台主机故障。
  - 关注 `tailscale netcheck` 中的 `IPv6` 行：
    - 显示 `IPv6: no, but OS has support`：说明系统协议栈本身支持 IPv6，只是当前未拿到可用公网 IPv6 路由；
    - 显示 `IPv6: yes, [2xxx:...]:<端口>`：说明已恢复全局 IPv6 UDP 探测。

### 2. 检查本机网卡、RA 路由通告与原生 IPv6 连通性（macOS）
```bash
# 1) 检查物理网卡（如 en0 有线、en1 Wi-Fi）是否仅有 fe80:: 链路本地地址
ifconfig en0
ifconfig en1
networksetup -listallnetworkservices
networksetup -getinfo Ethernet
networksetup -getinfo Wi-Fi

# 2) 检查是否收到上游路由器 RA（路由通告）或 DHCPv6，以及默认 IPv6 路由
ipconfig getv6packet en0
ipconfig getra en0
ndp -p
ndp -r
route -n get -inet6 default

# 3) 绕过系统代理直接测试公网 IPv6 连通性（注意 macOS ping6 不支持毫秒级 -W 参数）
ping6 -c 2 2400:3200::1
curl -6 -v --noproxy '*' https://api64.ipify.org
```
- **判别依据**：
  - 若 `networksetup -getinfo` 为 `IPv6: Automatic`、`sysctl net.inet6.ip6.accept_rtadv` 为 `1`，但 `ndp -p` / `ndp -r` 显示 `No advertising router`、`ipconfig getra` 返回 `not found`、`route -n get -inet6 default` 报 `not in table`，且 `ping6` / `curl -6 --noproxy '*'` 立即报错 `No route to host`，则说明**直连路由器未向内网下发 IPv6 RA/DHCPv6**。

### 3. 排除 Clash / FlClash 代理与系统防火墙干扰
```bash
# 检查系统代理与 IPv4/IPv6 路由表是否被 TUN 接管
scutil --proxy
netstat -rn -f inet
netstat -rn -f inet6

# 检查 macOS 应用防火墙及 Tailscale 扩展放行状态
/usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate
/usr/libexec/ApplicationFirewall/socketfilterfw --listapps
```
- **判别依据**：
  - macOS 系统内建组件也会创建多个仅带 `fe80::` 地址的 `utun` 接口；只要路由表中没有接管全局默认路由或 `198.18.0.0/15` 的代理 TUN 路由，仅开启 FlClash 系统代理（如 `127.0.0.1:7890`）不会阻止物理网卡获取公网 IPv6。
  - 若使用 TUN 模式，需确保 [`proxynexus.js`](../proxynexus.js)（`"direct"` 模式）中的 `tun.route-exclude-address` 已保留 `100.64.0.0/10` 与 `fd7a:115c:a1e0::/48`，且客户端界面侧未覆盖该排除列表。
  - 确认防火墙允许列表中包含 `io.tailscale.ipn.macsys.network-extension`（`Allow incoming connections`）。

### 4. 分析多层 NAT 拓扑与同网段双网卡端口竞争
```bash
route -n get default
traceroute -n -m 8 -w 2 223.5.5.5
```
- **多层私网 NAT 识别**：若 `traceroute` 前几跳连续出现多个私网地址（如 `192.168.1.1` → `192.168.x.1` → `172.16.x.x` → 运营商公网 CGNAT），且 Tailscale 上报中出现上游路由 WAN 口地址与多个漂移映射端口，说明处于多级 NAT 之下；中间任意一层关闭 IPv6 或未开启前缀下发（PD）/ 穿透，都会导致最底层内网全员失去 IPv6。
- **同网段双网卡并发问题**：若同一台主机同时启用有线（`en0`）和 Wi-Fi（`en1`）接入同一局域网，会向 Tailscale 上报两个同网段 IP 的 `:41641` Endpoint，并与局域网内其他 Tailscale 设备竞争 `41641` 映射端口；同时可顺查 `ifconfig en0` 的 `media` 协商速率，排查网线/端口意外降速至 `100baseTX` 的情况。

### 5. 恢复方案与闭环验证
1. **恢复路由器 IPv6 下发**：
   - 在光猫/主路由确认已获取运营商公网 IPv6 及前缀（优先光猫桥接 + 主路由拨号并启用 SLAAC / DHCPv6-PD）；
   - 二级路由器优先改为 **AP（桥接）模式**以减少一层 NAT 并直接透传 IPv6；若必须保留二级路由模式，开启 **IPv6 Passthrough / Relay（中继）** 或分配下级前缀，并注意放行必要的 IPv6 入站/回包流量。
2. **精简本机网卡接入**：固定有线接入时建议关闭同网段 Wi-Fi，避免双网卡重复上报 Endpoint 与端口争抢。
3. **验证闭环**：
   - `ifconfig en0` 出现非 `fe80::` 的公网 IPv6 地址；
   - `ping6 -c 2 2400:3200::1` 延迟正常、无丢包；
   - `tailscale netcheck` 显示 `IPv6: yes`；
   - `tailscale debug netmap` 中本机及同网段设备均已上报公网 IPv6 `:41641` Endpoint；
   - 跨网对端运行 `tailscale ping --c 2 <peer>` 确认返回对方公网 `[240x:...]:41641` 直连低延迟，不再走 DERP 中继。
