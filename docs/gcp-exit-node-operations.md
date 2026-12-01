# GCP 落地节点基本信息与运维备忘

本文记录 ProxyNexus 所配套 GCP 落地服务器的基础环境信息、防火墙结构及端口变更速查命令，方便后续直接核对与维护，无需每次重新登录控制台查找路径。

> 安全约定：本文不包含真实公网 IP（`<GCP_PUBLIC_IP>`）、内网 IP（`<GCP_INTERNAL_IP>`）、GCP 项目 ID（`<GCP_PROJECT_ID>`）、Shadowsocks-2022 密钥（`<GCP_SS_PASSWORD>`）、Reality UUID / 私钥 / 公钥 / ShortID（`<GCP_REALITY_*>`）或任何个人账号凭据。

---

## 一、实例与服务基本信息

| 项目 | 当前值 | 说明 |
| --- | --- | --- |
| 实例名称 | `gcp-exit-node` | Compute Engine 虚拟机（`RUNNING`，网络标签 `ss-exit`） |
| 可用区（Zone） | `us-west1-b` | 登录 SSH 时需指定该 zone |
| 机型 / CPU | `e2-micro`（`2 vCPU`，`Intel Xeon @ 2.20GHz`，`x86_64`） | 共享核架构 |
| 内存 / Swap | `969Mi` RAM / `0B`（无 Swap） | 开启中转 + 直连双服务后可用内存约 `540Mi` |
| 启动磁盘 | `gcp-exit-node`（`30 GB`、`pd-standard`、`boot` / `autoDelete: true`） | `/dev/sda1` 实测已用 `2.4G`（`9%`）、剩余 `26G`；无额外磁盘与快照（`0` snapshots） |
| 调度策略 | `provisioningModel: STANDARD`、`preemptible: false` | `automaticRestart: true`、`onHostMaintenance: MIGRATE`（非抢占式） |
| 网络接口与协议栈 | `ens4`（`GVNIC`），仅全局 IPv4（无全局 IPv6） | 本机及出站均无 IPv6 回退问题 |
| 网络层级（Network Tier） | `STANDARD` | 走普通公网接入（匹配免费额度）；若需改走 Google 骨干网需切换 `PREMIUM` |
| 静态公网 IP | `gcp-exit-node-ip`（`us-west1` / `STANDARD` / `EXTERNAL` / `IN_USE`） | 已由实例公网 IP 转为静态保留（`2026-11-30`）；删除实例时需同步释放以免产生闲置费用 |
| 操作系统与内核 | `Debian GNU/Linux 12 (bookworm)` / `6.1.0-56-cloud-amd64`（`x86_64`） | — |
| 内核 TCP 调优 | `bbr` + `fq`（`2026-11-30` 已生效） | 已持久化于 `/etc/modules-load.d/proxynexus-bbr.conf` 与 `/etc/sysctl.d/99-z-proxynexus-tcp.conf` |
| 中转代理服务 | `shadowsocks-rust.service`（`shadowsocks 1.25.0`，`enabled`） | 入口 `0.0.0.0:443`（TCP + UDP），`2022-blake3-aes-128-gcm`；`/usr/local/bin/ssserver`（`root` 运行，内存约 `2.0M`） |
| 中转配置文件 | `/etc/shadowsocks-rust/config.json` | 已启用 `"mode": "tcp_and_udp"`、`"fast_open": false`、`"no_delay": true`（`2026-12-01` 已生效并保留 `.bak`） |
| 直连代理服务 | `sing-box.service`（`v1.14.6`，`enabled`，`2026-11-30` 已上线） | 入口 `0.0.0.0:8443`（TCP），VLESS + `xtls-rprx-vision` + Reality（SNI：`dl.google.com`）；`/usr/bin/sing-box`（`sing-box` 用户运行，内存约 `13.7M`） |
| 直连配置文件 | `/etc/sing-box/config.json` | 权限 `root:sing-box` `640`；含私钥，切勿公开 |

---

## 二、防火墙与端口状态

1. **GCP VPC 防火墙**
   - 规则名称：`allow-ss-exit`（`INGRESS`，`TARGET_TAGS: ['ss-exit']`）
   - 当前放行：`tcp:443`、`udp:443`、`tcp:8443`
   - 协议说明：`443` 供 `shadowsocks-rust` 使用，其中常规网页、API 请求与节点测速走 **TCP**、HTTP/3（QUIC）等 UDP 流量走 **UDP**；`8443` 供 `sing-box` VLESS-Reality 直连使用，仅需放行 **TCP**。
2. **虚拟机本机防火墙**
   - 未安装 `ufw`；`iptables` 默认 `INPUT` 策略为 `ACCEPT`，无本机端口拦截。
3. **本机端口占用情况**
   - `443`（TCP + UDP）由 `ssserver` 独占监听；`8443`（TCP）由 `sing-box` 独占监听；均未部署 Nginx / Caddy / Apache 等 Web 服务。

---

## 三、常用排查与端口变更命令

### 1. 在 GCP Cloud Shell（管理终端）操作

> 注意：打开网页端 Cloud Shell（提示符为 `...@cloudshell`）时仍在管理容器内，需通过 `gcloud compute ssh` 进入 `gcp-exit-node` 才能查看服务端口。

```bash
# 查看实例与当前状态
gcloud compute instances list

# 查看项目 VPC 防火墙规则
gcloud compute firewall-rules list --format="table(name,direction,allowed,targetTags)"

# 登录 GCP 落地虚拟机
gcloud compute ssh gcp-exit-node --zone=us-west1-b

# 更新放行端口（例如改到新端口时）
gcloud compute firewall-rules update allow-ss-exit --allow=tcp:<新端口>,udp:<新端口>
```

### 2. 在 `gcp-exit-node` 虚拟机内部操作

```bash
# 检查目标端口监听情况与占用进程（确认 TCP + UDP 均已监听）
sudo ss -tulnp | grep ':443\b'

# 检查当前配置文件端口（避免打印包含密钥的完整文件）
sudo grep -n '"server_port"' /etc/shadowsocks-rust/config.json

# 查看 / 重启服务
sudo systemctl status shadowsocks-rust --no-pager
sudo systemctl restart shadowsocks-rust
```

### 3. 修改入口端口时的联动清单

1. 先登录 `gcp-exit-node` 确认目标端口空闲，修改 `/etc/shadowsocks-rust/config.json` 中的 `"server_port"` 并重启 `shadowsocks-rust`。
2. 在 Cloud Shell 更新 `allow-ss-exit` 防火墙规则，同时放行新端口的 `tcp` 和 `udp`。
3. 在客户端脚本 [`override_desktop.js`](../override_desktop.js) 与 [`override_mobile.js`](../override_mobile.js) 中同步修改 `GCP_SS_PORT`，并在客户端重新加载脚本验证 `GCP-Relay`。

---

## 四、内核网络栈（BBR + TCP）与 `shadowsocks-rust` 调优

针对 `e2-micro`（`969Mi` 内存、无 Swap）在 `us-west1-b`（`STANDARD` 网络层级）下承载两跳链式代理与 AI 间歇性长连接的场景，已将默认 `cubic` + `fq_codel` 调整为 **BBR + `fq`** 并关闭空闲慢启动、开启路径 MTU 探测。

> 当前已应用状态（`2026-11-30` 内核调优、`2026-12-01` `shadowsocks-rust` `no_delay` 已在 `gcp-exit-node` 实机验证完成）：
> - 已加载 `tcp_bbr` 模块（`lsmod | grep tcp_bbr` 显示已引用），并写入 `/etc/modules-load.d/proxynexus-bbr.conf` 持久化开机加载。
> - 已写入 `/etc/sysctl.d/99-z-proxynexus-tcp.conf` 并通过 `sudo sysctl --system` 生效，实测 `sysctl` 返回 `bbr` / `fq` / `0` / `1` / `3`。
> - 已为 `/etc/shadowsocks-rust/config.json` 保留 `.bak` 备份并补充 `"no_delay": true`（`2026-12-01` 重启生效），当前实测为 `"mode": "tcp_and_udp"`、`"fast_open": false`、`"no_delay": true`，`0.0.0.0:443` TCP+UDP 监听正常（`"fast_open"` 因链式前置兼容性考量暂保持 `false`）。
> - 注意：Debian 下 `sysctl` 位于 `/usr/sbin/sysctl`，普通用户直接运行需加 `sudo`；切勿套用大内存机型常见的 `64MB/128MB` `rmem`/`wmem` 调优模板，以免 `e2-micro` 内存吃紧。

### 1. 调优项对照表

| 参数 | Debian 默认基线 | 调优目标值 | 作用说明 |
| --- | --- | --- | --- |
| `net.core.default_qdisc` | `fq_codel` | `fq` | BBR 依赖 Fair Queueing 精确控制发包 pacing |
| `net.ipv4.tcp_congestion_control` | `cubic` | `bbr` | 改善跨太平洋 `STANDARD` 公网偶发丢包时的降窗与尾延迟抖动 |
| `net.ipv4.tcp_slow_start_after_idle` | `1` | `0` | 避免 AI 对话停顿数秒后连接窗口回缩并重新慢启动爬坡 |
| `net.ipv4.tcp_mtu_probing` | `0` | `1` | 降低两跳代理叠加封装后遇到小 MTU 链路的偶发分片/黑洞卡顿 |
| `net.ipv4.tcp_fastopen` | `1` | `3` | 同时启用客户端与服务端 TCP Fast Open（`1` 仅客户端，`3` 为双端） |

### 2. 登录 `gcp-exit-node` 并检查现状

在 GCP Cloud Shell 中进入虚拟机（见上文第三节），先只读确认当前参数及可用模块：

```bash
# 查看当前 TCP 调优参数
sudo sysctl net.ipv4.tcp_congestion_control net.core.default_qdisc net.ipv4.tcp_slow_start_after_idle net.ipv4.tcp_mtu_probing net.ipv4.tcp_fastopen

# 确认当前目录中是否已有自定义 sysctl 文件，避免顺序覆盖冲突
ls -la /etc/sysctl.d/

# 确认内核支持并加载 bbr（Debian 默认仅包含 reno cubic，需显式加载 tcp_bbr）
sudo modprobe tcp_bbr
sudo sysctl net.ipv4.tcp_available_congestion_control
```

### 3. 写入持久化配置并立即生效

由于 Debian 中已存在 `99-sysctl.conf -> ../sysctl.conf`，新建排在其后的 `/etc/sysctl.d/99-z-proxynexus-tcp.conf`（以及开机自动加载 `tcp_bbr` 的 `/etc/modules-load.d/proxynexus-bbr.conf`），避免重启后失效或被覆盖：

```bash
# 确保每次重启自动加载 tcp_bbr 模块
echo tcp_bbr | sudo tee /etc/modules-load.d/proxynexus-bbr.conf

sudo tee /etc/sysctl.d/99-z-proxynexus-tcp.conf <<'EOF'
# ProxyNexus: BBR + AI 长连接低尾延迟调优（适配 e2-micro 1GB RAM）
net.core.default_qdisc = fq
net.ipv4.tcp_congestion_control = bbr
net.ipv4.tcp_slow_start_after_idle = 0
net.ipv4.tcp_mtu_probing = 1
net.ipv4.tcp_fastopen = 3
EOF

# 立即应用所有 /etc/sysctl.d/ 配置
sudo sysctl --system
```

### 4. 验证内核参数与 `shadowsocks-rust` 参数

```bash
# 1) 验证 sysctl 已生效（应全部显示目标值）
sudo sysctl net.ipv4.tcp_congestion_control net.core.default_qdisc net.ipv4.tcp_slow_start_after_idle net.ipv4.tcp_mtu_probing net.ipv4.tcp_fastopen

# 2) 确认 tcp_bbr 模块已加载
lsmod | grep tcp_bbr

# 3) 只读检查 shadowsocks-rust 非敏感性能选项（避免打印 password 字段）
sudo grep -E '"(no_delay|fast_open|mode)"' /etc/shadowsocks-rust/config.json
```

若需调整 `/etc/shadowsocks-rust/config.json` 性能选项（或回滚至 `.bak` 备份）：

```bash
# 备份后修改并重启（"no_delay": true 已于 2026-12-01 应用；若需回滚可直接覆盖回 .bak）：
sudo cp /etc/shadowsocks-rust/config.json /etc/shadowsocks-rust/config.json.bak
# sudo mv /etc/shadowsocks-rust/config.json.bak /etc/shadowsocks-rust/config.json
sudo systemctl restart shadowsocks-rust
sudo systemctl status shadowsocks-rust --no-pager
```

### 5. 回滚方法

如调优后需要恢复默认基线：

```bash
sudo rm -f /etc/sysctl.d/99-z-proxynexus-tcp.conf /etc/modules-load.d/proxynexus-bbr.conf
sudo sysctl -w net.core.default_qdisc=fq_codel
sudo sysctl -w net.ipv4.tcp_congestion_control=cubic
sudo sysctl -w net.ipv4.tcp_slow_start_after_idle=1
sudo sysctl -w net.ipv4.tcp_mtu_probing=0
sudo sysctl -w net.ipv4.tcp_fastopen=1
```

---

## 五、直连入口部署：`sing-box`（VLESS + Vision + Reality，端口 `8443`）

在保留 `shadowsocks-rust`（`443`，TCP + UDP，供机场中转 `GCP-Relay` 使用）不动的前提下，可在同一台 `gcp-exit-node` 上并行部署 `sing-box` 提供本地直连入口（`8443`，TCP，VLESS + `xtls-rprx-vision` + Reality），互不抢占端口。

> 内存与端口说明：
> - `gcp-exit-node` 当前剩余可用内存约 `581Mi`，单用户 `sing-box` 纯转发占用通常在几十 MB 量级，可与 `shadowsocks-rust` 并存。
> - 直连方案暂选 `8443`（TCP），待对比实测确认直连稳定性后再评估是否与 `443` 对调。

### 1. 在 GCP Cloud Shell 放行 `tcp:8443`

> 重要：`gcloud compute firewall-rules update --allow` 为**全量覆盖**而非增量追加，必须同时保留 `tcp:443,udp:443`，避免误断现有的 `shadowsocks-rust` 入口。

```bash
# 确认当前规则内容
gcloud compute firewall-rules describe allow-ss-exit --format="yaml(name,allowed,targetTags)"

# 同时放行 443(TCP+UDP) 与 8443(TCP)
gcloud compute firewall-rules update allow-ss-exit --allow=tcp:443,udp:443,tcp:8443

# 再次核对放行列表
gcloud compute firewall-rules list --format="table(name,direction,allowed,targetTags)"
```

### 2. 登录 `gcp-exit-node` 检查端口与 Reality 握手目标

```bash
# 确认 8443 端口空闲
sudo ss -tulnp | grep ':8443\b' || echo "8443 空闲"

# 检查伪装目标（以 dl.google.com 为例）是否正常支持 TLS 1.3 + HTTP/2
curl -sI --tlsv1.3 --http2 https://dl.google.com/ | head -n 5
```

### 3. 安装官方 `sing-box`（SagerNet APT 仓库）

```bash
sudo mkdir -p /etc/apt/keyrings
sudo curl -fsSL https://sing-box.app/gpg.key -o /etc/apt/keyrings/sagernet.asc
sudo chmod a+r /etc/apt/keyrings/sagernet.asc

sudo tee /etc/apt/sources.list.d/sagernet.sources <<'EOF'
Types: deb
URIs: https://deb.sagernet.org/
Suites: *
Components: *
Enabled: yes
Signed-By: /etc/apt/keyrings/sagernet.asc
EOF

sudo apt-get update
sudo apt-get install -y sing-box
sing-box version
```

### 4. 生成凭据并写入 `/etc/sing-box/config.json`

以下命令会在虚拟机本地生成随机 `UUID`、Reality X25519 密钥对与 `ShortID`，备份默认配置，写入 `8443` 服务端配置，并仅在终端回显客户端所需参数（**切勿把 `PrivateKey` 写入仓库或公开分享**）：

```bash
# 1) 生成凭据（只在当前 shell 内存中暂存）
REALITY_UUID=$(sing-box generate uuid)
KEYPAIR_OUT=$(sing-box generate reality-keypair)
REALITY_PRIVATE_KEY=$(printf '%s\n' "$KEYPAIR_OUT" | awk '/PrivateKey/ {print $NF}')
REALITY_PUBLIC_KEY=$(printf '%s\n' "$KEYPAIR_OUT" | awk '/PublicKey/ {print $NF}')
REALITY_SHORT_ID=$(od -An -tx1 -N8 /dev/urandom | tr -d ' \n')

# 2) 备份默认配置（如存在）
[ -f /etc/sing-box/config.json ] && sudo cp /etc/sing-box/config.json /etc/sing-box/config.json.bak

# 3) 写入 VLESS + Vision + Reality 服务端配置（监听 0.0.0.0:8443）
sudo tee /etc/sing-box/config.json >/dev/null <<EOF
{
  "log": {
    "level": "info",
    "timestamp": true
  },
  "inbounds": [
    {
      "type": "vless",
      "tag": "vless-reality-in",
      "listen": "0.0.0.0",
      "listen_port": 8443,
      "users": [
        {
          "uuid": "${REALITY_UUID}",
          "flow": "xtls-rprx-vision"
        }
      ],
      "tls": {
        "enabled": true,
        "server_name": "dl.google.com",
        "reality": {
          "enabled": true,
          "handshake": {
            "server": "dl.google.com",
            "server_port": 443
          },
          "private_key": "${REALITY_PRIVATE_KEY}",
          "short_id": [
            "${REALITY_SHORT_ID}"
          ],
          "max_time_difference": "1m"
        }
      }
    }
  ],
  "outbounds": [
    {
      "type": "direct",
      "tag": "direct"
    }
  ]
}
EOF

# 4) 设置最小可读权限（sing-box 1.12+ 默认以 sing-box 用户运行）
if id sing-box >/dev/null 2>&1; then
  sudo chown root:sing-box /etc/sing-box/config.json
  sudo chmod 640 /etc/sing-box/config.json
else
  sudo chmod 600 /etc/sing-box/config.json
fi

# 5) 校验配置语法并启动开机自启
sudo sing-box check -c /etc/sing-box/config.json && sudo systemctl enable --now sing-box

# 6) 打印客户端接入所需参数（不含 PrivateKey；请妥善保存在本地备忘）
echo "PORT=8443"
echo "SNI=dl.google.com"
echo "UUID=${REALITY_UUID}"
echo "PUBLIC_KEY=${REALITY_PUBLIC_KEY}"
echo "SHORT_ID=${REALITY_SHORT_ID}"
```

### 5. 验证服务与端口监听

```bash
# 确认 sing-box 正常运行且无报错
sudo systemctl status sing-box --no-pager
sudo journalctl -u sing-box -n 20 --no-pager

# 确认 8443 (TCP) 与原 443 (TCP+UDP) 均处于监听状态
sudo ss -tulnp | grep -E ':(443|8443)\b'
```

### 6. 回滚或下线直连入口

```bash
# 在 gcp-exit-node 停止并禁用 sing-box
sudo systemctl disable --now sing-box

# 在 GCP Cloud Shell 收回 8443 防火墙端口（仅保留 443）
gcloud compute firewall-rules update allow-ss-exit --allow=tcp:443,udp:443
```

---

## 六、链路使用备忘

- 两份覆写脚本中 `GCP-Relay` 默认通过 `GCP_Relay`（`dialer-proxy`）经机场节点中转至 GCP，避免裸 Shadowsocks-2022 长期直接过跨境链路触发端口限速或阻断；同时在实测中，国内直连 `us-west1` 可能出现偶发高延迟抖动，由低延迟亚洲节点中转通常更稳。
- 切换不同机场订阅时若 `GCP-Relay` 持续超时，优先排查两处：
  1. 目标机场节点是否限制了出站端口（切换至 `443` 后通常可通用）；
  2. `GCP_Relay` 默认优先走 `GCP_Relay_Auto`（筛选美/日节点）或 `♻️ 自动选择` 时，是否因刚切换订阅首节点尚未测完而暂时经过高延迟远距离节点。
