# 中兴 F50（MU300）双设备配置与基本信息记录

本文记录当前维护的两台普通版中兴 F50（硬件代号 `MU300`，均不安装 Tailscale）的基础信息、配置过程、已验证状态与日常启停方法，便于后续复盘与切换。

> 安全约定：本文不包含任何 `SUB_AUTH_TOKEN`、节点凭据、真实订阅 URL、个人 Tailnet 域名/IP、IMEI、ICCID、IMSI、手机号或 Wi-Fi 密码。Mac Mini `proxynexus-serve` 服务端与 Funnel 接入细节见 [`proxynexus-serve.md`](proxynexus-serve.md)。

最后更新：`2026-12-23`

---

## 一、两台 F50 对比总览

| 项目 | 设备 A：双系统 F50（折腾/测试机） | 设备 B：主力 F50（宿舍有线出口机） |
| --- | --- | --- |
| **硬件与代号** | 中兴 F50（`MU300`） | 中兴 F50（`MU300`，固件 `F50_FLYMODEM_ZYV1.0.0B09`，槽位 `_a`） |
| **系统形态** | 双系统 OpenWrt `25.12.6`（`mu300-linux`） | 原厂 Android `13`（`aarch64`，kernel `5.4.254`） |
| **管理后台** | LuCI / OpenClash（LAN `192.168.77.1/24`） | 原厂后台（`192.168.0.1`）+ UFI-Tools（`:2333`）+ MetaCubeXD（`:9091/ui/`） |
| **代理方案** | OpenClash / Mihomo（`云-Mini-Remote` 订阅） | Magisk `28103` + `box_for_root v1.10.2` + `Mihomo v1.19.35`（`tproxy`） |
| **Type-C 转 RJ45（一分二供电）** | 当前 `mu300-linux` 未适配 USB Host（详见第二节） | **支持**（原厂内核含 `r8152` / `cdc_ether` / `cdc_ncm` / `asix` / `ax88179`） |
| **USB Gadget 直插（`usb0`）** | 已启用 `NCM`（`ncm.usb0`）并桥入 `br-lan` | `usb0` 枚举存在，但未接入 `br0`（调试走 `adb forward`） |
| **Wi-Fi 规格** | 单频（`wlan0`） | 原厂双频 Wi-Fi |
| **当前代理状态** | **启用中**（`云-Mini-Remote` 走透明代理刷新 Funnel） | **已装好但暂时停用**（仅作正常 5G / 有线网络使用，详见第三节） |

---

## 二、设备 A：双系统 F50（OpenWrt `25.12.6` + OpenClash）

### 1. 基本配置与代理链路
- **LAN 与防火墙**：`192.168.77.1/24`，DHCP `.100`～`.249`；`wlan0` 与 `usb0`（NCM Gadget）均桥入 `br-lan`，LAN → WAN 转发正常；系统时区已校正为北京时间 `CST-8`。
- **回退旧静态方案**：早期临时部署的 `openclash_custom_overwrite.sh`（QuickJS + Ruby + 空 GCP JSON）已从备份恢复并清理（备份目录保留在 `/root/mu300-proxynexus-backup-20261223/`），卸载了相关临时包，避免空 GCP JSON 过滤掉服务端生成的 GCP 组。
- **现行订阅方案（0 元免域名）**：
  - 广电蜂窝直连 Mac Mini Funnel `*.ts.net:8443` 4 个边缘 IPv4 均在 TLS `ClientHello` 后报 `(-0x7280) SSL - The connection indicated an EOF`（`curl 35`），IPv6 连接失败（`curl 7`）。
  - 采用「首份 `云-Mini.yaml` 手动上传引导 + `router_self_proxy=1` 透明代理刷新 Funnel」闭环：共 `31` 个策略组、`19` 个 `rule-providers`（含 `GCP_Exit`、`Google_GCP`、`ChatGPT_GCP`、`Claude_GCP`、`Muse_GCP`、`GCP_Relay` 等），`Mihomo -t` 校验通过。
  - 在「配置管理」页点击 `↻` 图标可直观刷新 `subscription-userinfo` 流量/到期信息与更新时间；手动上传的 `云-Mini.yaml` 保留作离线兜底，带订阅地址的 `云-Mini-Remote.yaml` 为日常刷新配置。
- **已知边界**：
  - 设备 `crontab` 默认订阅计划为每周一凌晨 4 点（非 15 分钟轮询）；
  - OpenClash IPv6 代理与 LAN IPv6（RA/DHCPv6/NDP）当前关闭，仅走 IPv4 代理；
  - 本机 HTTP `7890` 无凭据请求返回 `407` 系 OpenClash UCI 运行态注入的入站认证，不影响透明转发。

### 2. USB Host / 有线扩展坞核查结论
- 实际在宿舍另一台原厂 F50 上已证实：通过「**Type-C 一转二（外接供电） + Type-C 转 RJ45 扩展线 → 小米路由器 WAN 口**」可稳定工作，证明 **F50 硬件在有外接供电下支持 USB Host**。
- 当前这台双系统 OpenWrt（`mu300-linux`）暂无法直接照搬，原因在软件层：
  1. `mu300-usb` 脚本按机型拦截，仅放行 `U30 Air`，将 F50 判为不支持；
  2. 虽然设备树有 `usb-role-switch` 且未将 DWC3 `dr_mode` 写死为 `peripheral`，但 `/sys/class/usb_role/...` 下无可用的 `role` 切换文件；
  3. 5.4 内核模块目录仅有 `asix`、`ax88179_178a`、`rndis_host`（未加载），缺少 `r8152`、`cdc_ether`、`cdc_ncm`；`br-lan` 仅配置 `usb0`，不会将新 `eth*` 自动入桥。

---

## 三、设备 B：主力 F50（原厂 Android 13 + UFI-Tools + Magisk + Mihomo）

### 1. 基础环境与内核能力（实机核验）
- **设备与固件**：`ro.product.device=MU300`、`ro.build.display.id=F50_FLYMODEM_ZYV1.0.0B09`、`ro.boot.slot_suffix=_a`、Android `13` / `aarch64` / kernel `5.4.254`。
- **代理与 USB 网卡内核支持**：
  - `/dev/tun` 存在，`CONFIG_TUN=y`，`CONFIG_NETFILTER_XT_TARGET_TPROXY=y`；
  - `CONFIG_USB_RTL8152=y`、`CDC ethernet/NCM=y`，`ASIX` / `AX88179` 模块可见。
- **Root / Magisk**：`Magisk 1e3edb88 (28103)`（Ramdisk：`是`）。
- **已装组件**：
  - **UFI-Tools**（`com.minikano.f50_sms`）：监听 `:2333`（Web 后台）；
  - **`box_for_root`**：`v1.10.2`（`taamarin/box_for_magisk`），`/data/adb/service.d/box_service.sh` 与 `/system/bin/sbfr` 就绪；
  - **`Mihomo` 内核**：`Meta v1.19.35 android arm64`（`with_gvisor`），部署于 `/data/adb/box/bin/xclash/mihomo`（`755`），软链 `/data/adb/box/bin/clash`；
  - **`MetaCubeXD` 面板**：`v1.281.1`，解压于 `/data/adb/box/clash/dashboard/`；
  - **地理库**：`Country.mmdb`（`country-lite.mmdb`，`409,726` 字节）与 `GeoSite.dat`（`4,378,050` 字节）。

### 2. 配置过程与 F50 专属适配
1. **无屏激活 Magisk**：
   - 因该机 `adb shell input` 连续返回 `error: closed` 且 `scrcpy 5.2` 默认音频抓流报 `UnsupportedOperationException`，改用 `scrcpy.exe --no-audio` 投屏手动点击「需要修复运行环境 → 确定」并重启；
   - 重启后在 Magisk「超级用户」中开启 `[SharedUID] Shell`（`com.android.shell`），验证 `su` / `/system_ext/bin/su` / `/debug_ramdisk/su -c id` 均返回 `uid=0(root)`。
2. **安装 `box_for_root`**：无音量键安装脚本每项 10 秒超时走默认，通过 `nohup` 脱离 ADB 管道完成安装（`EXIT:0`）并重启激活。
3. **关键适配项**：
   - `/data/adb/box/ap.list.cfg`：包含 `allow ap+`、`allow wlan+`、`allow rndis+`、`allow swlan+`、`allow ncm+`、**`allow eth+`**（覆盖 RJ45 扩展坞）与 **`allow br+`**（覆盖 `br0` 热点）；
   - `/data/adb/box/settings.ini`：`bin_name="clash"`、`xclash_option="mihomo"`、`network_mode="tproxy"`、`tproxy_port="9898"`、`redir_port="9797"`、`ipv6="false"`、`update_subscription="false"`；
   - `/data/adb/box/clash/config.yaml`（权限 `600`，`184,764` 字节）：由 Mac Mini `/sub/<SUB_AUTH_TOKEN>/f50.yaml` 导出并补齐 `mixed-port: 7890`、`redir-port: 9797`、`tproxy-port: 9898`、`allow-lan: true`、`bind-address: "*"`、`ipv6: false`、`external-controller: 0.0.0.0:9091`（避开原厂占用的 `9090`）、`external-ui: dashboard`、`dns.listen: 0.0.0.0:1053` 与国内 `default-nameserver` / `proxy-server-nameserver` / `nameserver` + `fake-ip`；
   - 补齐 `GeoSite.dat` 后，`mihomo -t` 校验通过（`513ms`）。
4. **验证结果（启用代理时）**：
   - 整机重启后 `mihomo`（监听 `9091`/`9898`/`9797`/`7890`/`1053`）、`UFI-Tools`（`2333`）与 `iptables BOX_EXTERNAL`（`38` 行，含 `br+` 与 `eth+` TCP+UDP TPROXY 规则）全部自动拉起；
   - `9091/proxies` 共 `32` 个策略组（含 `GCP_Exit`、`GCP_Exit_Auto`、`GCP_Relay`、`GCP_Relay_Auto`、`Google_GCP`、`ChatGPT_GCP`、`Claude_GCP`、`Muse_GCP`、`APNs_Auto`、`YouTube_Auto`、`Brokers`、`GLOBAL` 等）；
   - 5G SA（`NR_SA`）拨通后，经本机 `7890` 代理实测 `https://www.gstatic.com/generate_204` 返回 **`HTTP 204`**，Funnel 根路径返回 **`HTTP 404`**（TLS 握手与路径畅通）。
5. **信号实测备忘（`2026-12-23 17:55`）**：
   - 当前室内驻网 `5G SA n28`（`30 MHz`）：`ssRsrp = -109 ~ -113 dBm`、`ssSinr = 2 ~ 3 dB`、`level = 0~1`（偏弱～很差），直连 `ping 223.5.5.5` 0% 丢包、平均 `68.8 ms`（`46.8 ~ 100.0 ms`）；对比此前 `4G B41`（`RSRP -73 dBm`、`SINR 29 dB` 优秀），室内若持续弱覆盖可按需在 UFI-Tools 切回 `4G B41` 或调整位置。

### 3. 当前状态与一键启停代理
- **当前状态**：按使用需求**暂时关闭代理、保留全部已安装组件**，仅作正常 5G / 有线网络使用（通过停用 `box.iptables` + `box.service` 并创建 Magisk 标准停用标记 `/data/adb/modules/box_for_root/disable` 防止重启自动拉起）。
- **日后重新开启代理**：
  1. 在 Magisk Manager 中打开 `box_for_root` 模块开关（或执行 `su -c "rm -f /data/adb/modules/box_for_root/disable"`）；
  2. 重启 F50（或手动执行 `su -c "/data/adb/box/scripts/box.service start && /data/adb/box/scripts/box.iptables enable"`）。
- **临时关闭代理**：
  - `su -c "/data/adb/box/scripts/box.iptables disable && /data/adb/box/scripts/box.service stop && touch /data/adb/modules/box_for_root/disable"`

### 4. 日常管理入口（设备 B）

| 后台 | 连 F50 Wi-Fi 热点 | 电脑 USB `adb forward` |
| --- | --- | --- |
| **中兴原厂后台** | `http://192.168.0.1` | — |
| **UFI-Tools 高级后台** | `http://192.168.0.1:2333` | `adb forward tcp:2333 tcp:2333` → `http://127.0.0.1:2333` |
| **Mihomo 代理面板** | `http://192.168.0.1:9091/ui/` | `adb forward tcp:9091 tcp:9091` → `http://127.0.0.1:9091/ui/` |

> 提示：USB 连接 Windows 时若 `usb0`（`Remote NDIS`）未接入 `br0`，可在 Windows 网络设置中禁用该虚拟网卡避免抢占默认路由，调试与访问后台统一走 `adb forward` 即可。

---

## 四、安全与待验证边界

- **`SUB_AUTH_TOKEN` 轮换**：`2026-12-23` 已完成原地轮换（新令牌 `200`、旧令牌 `404`）；本次未重置机场上游订阅链接。
- **未验证边界**：
  - 设备 B 停用代理后尚未插回宿舍「一分二供电 + Type-C 转 RJ45 扩展线 → 小米路由器 WAN」做最终连网复测；
  - 设备 B 的 `19` 个 `rule-providers` 此前为 `0/19`（蜂窝刚拨通时未手动触发刷新），待后续重新启用代理时触发更新确认 `19/19` 加载，并按需补充从 Funnel 自动刷新 `f50.yaml` 的脚本；
  - 设备 A 暂未实现无扩展坞外的自动关/开 Wi-Fi（需先确认 `usb0` 拔插时 `carrier` 状态变化或等 Host 模式适配）。
