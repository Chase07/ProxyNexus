/**
 * ============================================================
 * ProxyNexus Clash / Mihomo 通用扩展脚本（proxynexus.js）
 * ============================================================
 *
 *【当前两家机场的不同处理方式】
 *
 * 云：
 * 没有“♻️ 自动选择”组。
 * 自动创建该组，按节点名称排除机场信息、纯 IPv6/V6（放行 IPv6 双栈）、无痕/宽频/边缘、纯联通及超过 3 倍的节点（保留移动/电信/三网及香港等地区）。
 * 同时将其加入“🔰 手动选择”作为第一个选项。
 *
 * PAOLUZ：
 * 已经自带“♻️ 自动选择”组。
 * 保留原组位置与测速参数（仅将已知明文 http:// 测速地址如 gstatic/cloudflare generate_204 升级为 https://），
 * 并按与“云”一致的规则过滤其静态节点名单（按名称排除机场信息、纯 IPv6/V6、无痕/宽频/边缘、纯联通及超过 3 倍的节点）。
 *
 *【服务专用代理组】
 *
 * ChatGPT/OpenAI、Claude：
 * 各自使用对应网站测速和服务规则集。
 * 排除香港、纯 IPv6/V6（放行 IPv6 双栈）、无痕/宽频/边缘、纯联通、指定地区、高倍率节点。
 * 测速只检查探测网址的 HTTP 状态和延迟，
 * 不验证登录态、API 可用性或账号地区资格。
 *
 * Google（含 Gemini / Antigravity）与 YouTube：
 * YouTube 单独使用 YouTube_Auto（youtube.mrs + 静态核心视频域名），避免视频流量占用 GCP 出口。
 * 未启用 GCP 出口（GCP-Relay / GCP-Direct）时，Google 与 Gemini 共用 Google_Auto；原配置自带“♻️ 自动选择”（PAOLUZ）时仅保留美国，
 * 否则（云）限定美国、日本、新加坡、台湾（各服务组均已排除纯 IPv6/V6 与无痕/宽频/边缘节点，同时放行 IPv6 双栈节点；防送中主力由 Google_GCP 承担）。
 * 启用 GCP-Relay（填入 GCP_SS_SERVER 与 GCP_SS_PASSWORD）时注入 Shadowsocks-2022 节点 GCP-Relay（经 GCP_Relay / GCP_Relay_Auto 中转）；
 * 启用 GCP-Direct（填入 GCP_REALITY_UUID、GCP_REALITY_PUBLIC_KEY、GCP_REALITY_SHORT_ID，GCP_REALITY_SERVER 留空时默认复用 GCP_SS_SERVER）时注入 VLESS-Reality 节点 GCP-Direct；
 * 两者同时启用时额外生成 GCP_Exit_Auto（url-test 对比直连与中转）和 GCP_Exit（select 在 GCP_Exit_Auto / GCP-Direct / GCP-Relay 间切换），
 * 并由四个 fallback 自动容灾组（Google_GCP / ChatGPT_GCP / Claude_GCP / Muse_GCP）优先走 GCP_Exit（单路启用时直指该路）、失效时回退各自原服务自动组；其余 google.mrs 与 Meta 旗下大流量仍走机场。
 *
 * X 与 Grok：
 * 共用 SpaceX_Auto，使用 X 网站测速并合并两类域名规则。
 *
 * Meta 旗下产品与 Muse：
 * Meta AI、Facebook、Instagram、Threads、WhatsApp、Messenger、Oculus/Quest
 * 使用 MetaCubeX 对应远程域名集，并与 meta.ai 共用美国和新加坡节点组 Meta_Auto。
 * 启用 GCP 出口时仅 muse.ai 切入 Muse_GCP（[GCP_Exit 或单路 GCP 节点, Meta_Auto]），其余 Meta 流量仍在机场。
 *
 * GitHub：
 * 单独测速。
 * 允许香港，其他筛选条件不变。
 *
 * 富途牛牛、老虎证券与嘉信理财（Brokers）：
 * 创建 Brokers（select）总控组以及按地区拆分的 Brokers_HK / Brokers_SG（fallback 故障转移，600 秒探测一次），
 * 默认优先走 Brokers_HK（正常时固定首个香港可用节点不切换，仅在失效时自动故障转移），支持在面板一键切至 Brokers_SG 或港/新单节点（含手动备选的“宽频”标签节点）；
 * 避免频繁跳 IP 触发风控，并使三家券商流量在机场直连规则之前走境外代理。
 *
 *【Tailscale 模式说明（TAILSCALE_MODE）】
 *
 * - "none"（默认）：纯净分流版，不注入 Tailscale 节点/DNS/Hosts/规则，也不添加 route-exclude-address 与 DIRECT；
 *   适用于公开分享给他人、以及已在客户端启用原生 Tailscale 开关的设备（如 FlClash 0.9.6+）。
 * - "direct"：外置官方 Tailscale 客户端兼容模式，生成 100.64.0.0/10、fd7a:115c:a1e0::/48、ts.net
 *   与官方 Tailscale 进程名的 DIRECT 规则，并向 tun.route-exclude-address / dns.fake-ip-filter 合并追加排除项；
 *   适用于桌面端（macOS / Windows）配合官方 Tailscale 客户端。
 * - "builtin"：Mihomo 内置 type: tailscale 出站模式，追加 Tailscale 节点、ts://Tailscale、TAILSCALE_HOSTS
 *   与前置规则，并默认将 TAILSCALE_AUTH_KEY 留空（支持日志链接授权或临时填入一次性 key 上线后再清空）；
 *   适用于不支持原生 Tailscale 开关的客户端（如 iOS Mihomo 客户端）。
 * - 公开脚本切勿写入任何真实密钥、Auth Key、服务器 IP、个人 Tailnet 后缀或内网 IP。
 *
 *【兼容范围】
 *
 * 适用于支持 Mihomo / Concord 配置结构、JavaScript 扩展脚本接口与 HTTP rule-provider 的客户端
 * （如 FlClash、Clash Verge Rev、Clash for macOS、ProjectClash / iOS Mihomo 客户端等）。
 * 启用 "builtin" 模式时需客户端内核编译带 with_gvisor 且未加 no_tailscale。
 *
 * 只处理当前订阅 config.proxies 中的静态节点。
 * 不会把不同机场的节点合并成一个订阅。
 *
 * ============================================================
 */

function main(config) {
  // ==========================================================
  // 第一层：常用参数
  // ==========================================================

  // 服务专用组及“♻️ 自动选择”（含脚本补建与原配置自带的静态节点名单）最高允许的流量倍率。
  // 例如 [2.5] 可以进入，[4.0] 不可以。
  const MAX_MULTIPLIER = 3.0;

  // 没有倍率标签时暂按 1 倍处理。
  // 不代表机场真实的计费倍率。
  const DEFAULT_MULTIPLIER = 1.0;

  // 服务专用组每 5 分钟测速一次。
  const SERVICE_TEST_INTERVAL = 300;

  // 云的普通自动组：每 10 分钟测速一次。
  // 用较长周期减少手机与电脑上的测速开销。
  const NORMAL_TEST_INTERVAL = 600;

  // 自动测速切换容差，单位毫秒。
  // 适当放宽以减少网页浏览与 AI 使用时的频繁切节点。
  const TEST_TOLERANCE = 200;

  // 单次测速超时，单位毫秒。
  const TEST_TIMEOUT = 8000;

  // 服务网站测速认可的 HTTP 状态码。
  const SERVICE_STATUS = "200/301/302";

  // 服务域名规则集使用 Mihomo MRS 格式，每天更新一次。
  const RULE_PROVIDER_BASE_URL =
    "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite";
  const RULE_PROVIDER_INTERVAL = 86400;

  // Tailscale 接管模式（仅保留单份核心脚本，按模式控制 Tailscale 逻辑）：
  // - "none"（默认）：纯净分流版，不处理 Tailscale（适用于公开分享、FlClash 0.9.6+ 原生 Tailscale 开关）。
  // - "direct"：放行外置官方 Tailscale 客户端（生成 DIRECT 规则、route-exclude-address 与 fake-ip-filter）。
  // - "builtin"：注入 Mihomo 内置 type: tailscale 出站、ts://Tailscale、TAILSCALE_HOSTS 与前置规则（iOS 等例外设备）。
  const TAILSCALE_MODE = "none";
  const tailscaleMode = typeof TAILSCALE_MODE === "string" ? TAILSCALE_MODE.trim().toLowerCase() : "none";
  if (tailscaleMode !== "none" && tailscaleMode !== "direct" && tailscaleMode !== "builtin") {
    throw new Error(`Unsupported TAILSCALE_MODE: ${TAILSCALE_MODE}`);
  }
  // 内置 Tailscale 出站参数（仅 TAILSCALE_MODE === "builtin" 时生效）：
  // - TAILSCALE_AUTH_KEY 默认留空；仅非空时写入 auth-key（可由日志链接授权，或临时填入一次性 key 上线后再清空）。
  // - 公开仓库切勿写入真实密钥。
  const TAILSCALE_PROXY_NAME = "Tailscale";
  const TAILSCALE_HOSTNAME = "phone-clash";
  const TAILSCALE_AUTH_KEY = "";
  // 部分客户端若不支持 dns.nameserver-policy 中的 ts://Tailscale，可改为 false，
  // 仅保留 IP-CIDR 规则通过 Tailscale 内网 IP（如 http://100.x.x.x:<端口>）直连。
  const TAILSCALE_USE_MAGIC_DNS = true;
  // 可选静态 Tailscale Hosts 映射（公开模板保持为空对象；可通过 proxynexus-serve 从本地 secrets.json 注入）。
  // 实测 Android FlClash 可仅靠置顶的 "+.ts.net": "ts://Tailscale" 解析，但 iOS Clash-Client
  // 即使将 "+.ts.net" 置顶后去掉 hosts 仍会解析失败；启用本项会自动设置 dns.enable = true、
  // dns["use-hosts"] = true 并合并写入顶层 hosts，确保 iOS 也能直接解析私有 *.ts.net 域名。
  const TAILSCALE_HOSTS = {};

  // GCP Shadowsocks-2022 中转节点（默认留空模板；填入服务器 IP 与密码后自动启用）。
  // 公开仓库切勿写入真实服务器 IP 或密钥。
  const GCP_PROXY_NAME = "GCP-Relay";
  const GCP_RELAY_GROUP_NAME = "GCP_Relay";
  const GCP_RELAY_AUTO_GROUP_NAME = "GCP_Relay_Auto";
  const GCP_FALLBACK_INTERVAL = 120;
  const GCP_SS_SERVER = "";
  const GCP_SS_PORT = 443;
  const GCP_SS_CIPHER = "2022-blake3-aes-128-gcm";
  const GCP_SS_PASSWORD = "";
  // 留空时自动创建独立的 GCP_Relay select 组（优先包含美/日自动组 GCP_Relay_Auto、♻️ 自动选择 与全部单节点）；
  // 也可改为已有代理组或节点名作为 dialer-proxy。
  const GCP_DIALER_PROXY = "";

  // GCP VLESS-Reality 直连节点（默认留空模板；填入 UUID、PublicKey 与 ShortID 后自动启用）。
  // GCP_REALITY_SERVER 留空时默认复用 GCP_SS_SERVER；若直连部署在独立机器，可单独填写 IP。
  // 公开仓库切勿写入真实服务器 IP、UUID、PublicKey 或 ShortID。
  const GCP_DIRECT_PROXY_NAME = "GCP-Direct";
  const GCP_EXIT_GROUP_NAME = "GCP_Exit";
  const GCP_BEST_GROUP_NAME = "GCP_Exit_Auto";
  const GCP_BEST_TOLERANCE = 100;
  const GCP_REALITY_SERVER = "";
  const GCP_REALITY_PORT = 8443;
  const GCP_REALITY_UUID = "";
  const GCP_REALITY_PUBLIC_KEY = "";
  const GCP_REALITY_SHORT_ID = "";
  const GCP_REALITY_SERVERNAME = "dl.google.com";
  const GCP_REALITY_FLOW = "xtls-rprx-vision";
  const GCP_REALITY_FINGERPRINT = "chrome";

  // ==========================================================
  // 第二层：筛选正则表达式
  // ==========================================================
  //
  // 本层用于服务专用组与“♻️ 自动选择”（两套订阅统一筛选标准）。
  //
  // “♻️ 自动选择”统一按节点名称排除机场信息、纯 IPv6/V6（放行 IPv6 双栈）、无痕/宽频/边缘、纯联通与高倍率节点，但不限制地区；
  // 原配置自带“♻️ 自动选择”时同步过滤其静态节点名单，缺失时按同一标准新建。

  // 2.1 香港节点识别
  //
  // AI 组排除香港。
  // GitHub 允许香港。
  //
  // 只根据节点名称判断，不检测真实出口 IP。
  const HK = /香港|港岛|九龙|🇭🇰|Hong[\s_-]*Kong|\bHK\d*\b|\bHKG\b/i;

  // 2.2 指定地区排除
  //
  // 排除不打算用于服务专用组测速的地区。
  //
  // 日本、台湾、新加坡、美国、韩国、
  // 马来西亚、德国等不在这个黑名单中。
  //
  // 德国 GIA、美国 GIA 等线路可以保留。
  //
  // 英文全称使用单词边界，避免把城市名和两字母缩写误判为国家。
  // 要恢复一个地区，只需从正则里移除它。

  const REMOTE_REGION =
    /印度|\bindia\b|法国|\bfrance\b|澳大利亚|澳洲|\baustralia\b|英国|\bunited[\s_-]*kingdom\b|\bgreat[\s_-]*britain\b|\bengland\b|加拿大|\bcanada\b|荷兰|\bnetherlands\b|\bholland\b|印尼|印度尼西亚|\bindonesia\b|乌克兰|\bukraine\b|以色列|\bisrael\b|爱尔兰|\bireland\b|俄罗斯|\brussia\b|阿根廷|\bargentina\b|南非|\bsouth[\s_-]*africa\b|尼日利亚|\bnigeria\b|土耳其|\bturkey\b|\btürkiye\b|🇮🇳|🇫🇷|🇦🇺|🇬🇧|🇨🇦|🇳🇱|🇮🇩|🇺🇦|🇮🇱|🇮🇪|🇷🇺|🇦🇷|🇿🇦|🇳🇬|🇹🇷/i;

  // 2.3 机场信息类节点
  //
  // 例如剩余流量、到期提醒、官网说明等。
  //
  // 不让这些名称进入服务自动测速组。

  const INFO = /剩余|到期|套餐|流量|官网|客服|订阅信息|续费|重置|机上\s*Wi[-]?Fi|免认证/i;

  // 2.4 纯联通线路
  //
  // 联通优化 → 排除
  // 电信+联通优化 → 保留
  // 移动联通优化 → 保留
  // 三网优化 → 保留
  //
  // 只排除名称明确显示的纯联通线路。

  function isUnicomOnly(name) {
    return /联通/.test(name) && !/移动|电信|三网/.test(name);
  }

  // 2.5 地区、纯 IPv6 与特殊功能节点标签识别
  //
  // isIpv6OnlyNode 按名称标签将纯 IPv6 / V6 节点排除在“♻️ 自动选择”、
  // GCP_Relay 与所有服务专用组之外，同时放行明确标注“双栈 / dual-stack”的节点
  // （如“美国 C01 IPv6双栈 Gemini”“日本 C04 IPV6双栈本地路由”；不检测真实出口协议）。
  // SPECIAL_TAG_NODE 按名称排除“无痕”（DNS 广告拦截）、“宽频”（不保证 YouTube 地区）
  // 与“边缘”（低优先级边缘节点），仍保留在“🔰 手动选择”等原分组中备用；不排除“VIP6专属”。
  // Meta AI、Muse 组使用美国和新加坡；Google 组按是否自带“♻️ 自动选择”筛选美国或美/日/新/台。
  //
  // 只根据节点名称判断，不检测真实出口 IP 或协议。
  //
  // 例如：
  // 美国 A01 → 命中
  // 🇺🇸 美国 → 命中
  // United States 01 → 命中
  // USA01 / US01 → 命中

  const US = /美国|🇺🇸|United[\s_-]*States|\bUSA\d*\b|\bUS\d*\b/i;
  const IPV6_NODE = /IPv6|(?:^|[^A-Za-z0-9])V6(?:$|[^A-Za-z0-9])/i;
  const DUAL_STACK_NODE = /双栈|dual[\s_-]*stack/i;
  const SPECIAL_TAG_NODE = /无痕|宽频|边缘/;
  const BROADBAND_NODE = /宽频/;
  const EXCLUDED_BROKER_SPECIAL_TAG_NODE = /无痕|边缘/;

  function isIpv6OnlyNode(name) {
    return IPV6_NODE.test(name) && !DUAL_STACK_NODE.test(name);
  }
  const JAPAN = /日本|🇯🇵|Japan|\bJP\d*\b|\bJPN\b|东京|大阪|Tokyo|Osaka|Nagoya|Yokohama|Sapporo/i;
  const SINGAPORE = /新加坡|🇸🇬|Singapore|\bSG\d*\b|\bSIN\d*\b/i;
  const TAIWAN = /台湾|臺灣|🇹🇼|Taiwan|\bTW\d*\b|\bTWN\b|台北|高雄|Taipei|Kaohsiung/i;

  // ==========================================================
  // 第三层：读取节点倍率
  // ==========================================================

  /**
   * 从名称解析倍率。
   *
   * 示例：
   *
   * [0.5] -> 0.5
   * [2.5] -> 2.5
   * [5x] -> 5
   * [10.0] -> 10
   * (2x) -> 2
   * 倍率2.5 -> 2.5
   *
   * 没有倍率标签时返回 DEFAULT_MULTIPLIER。
   *
   * 这个函数不会向机场查询真实计费规则。
   */

  function getMultiplier(name) {
    const patterns = [
      // [2.5]、[5x]、(2x)
      /[\[【(（]\s*(\d+(?:\.\d+)?)\s*(?:[xX×]|倍)?\s*[\]】)）]/,

      // 倍率2.5、rate: 2.5
      /(?:倍率|rate)\s*[:：]?\s*(\d+(?:\.\d+)?)/i,

      // 2倍、0.5x
      /(?:^|[\s_-])(\d+(?:\.\d+)?)\s*(?:倍|[xX×])(?=$|[\s_-])/i
    ];

    for (const pattern of patterns) {
      const found = name.match(pattern);

      if (found) {
        const value = Number(found[1]);
        if (Number.isFinite(value)) {
          return value;
        }
      }
    }

    return DEFAULT_MULTIPLIER;
  }

  // ==========================================================
  // 第四层：读取并筛选当前订阅节点
  // ==========================================================

  // 4.1 读取全部正常静态节点，并统一“♻️ 自动选择”的候选节点筛选规则
  //
  // allNames 保留所有非信息类静态节点（仅排除机场信息、官网入口、内置 Tailscale、GCP-Relay 与 GCP-Direct）。
  // isNormalAutoCandidateName / normalAutoNames 统一用于：
  // - 缺少“♻️ 自动选择”的订阅（如云）新建普通自动组
  // - 已自带“♻️ 自动选择”的订阅（如 PAOLUZ）过滤其静态候选节点
  // - GCP_Relay 的默认单节点列表
  // 筛选标准：
  // - 不限制地区（香港等地区均保留，VIP6专属等正常编号节点亦保留）
  // - 保留移动、电信、三网及复合优化节点
  // - 放行明确标注“双栈 / dual-stack”的 IPv6 双栈节点
  // - 按节点名称排除机场信息、纯 IPv6/V6、无痕/宽频/边缘、纯联通及超过 3 倍的节点（不检测真实出口协议或计费倍率）
  //
  // 例如：
  // 1 官网 tcp.bet → 排除
  // 剩余流量 100GB → 排除
  // IPv6 日本 C01 移动宽带优化 → 排除（纯 IPv6）
  // 美国 C01 IPv6双栈 Gemini → 保留（IPv6 双栈）
  // 日本 C04 IPV6双栈本地路由 → 保留（IPv6 双栈）
  // 香港宽频B0 / 日本边缘B1 / 美国无痕D1 → 排除（宽频/边缘/无痕）
  // 香港 A02 联通优化 → 排除（纯联通）
  // 美国 A03 [5x] → 排除（高倍率）
  // 日本 A01 移动优化 → 保留
  // 台湾 C09 电信优化 → 保留

  const isTailscaleNodeType = (type) => type === "tailscale" || type === "mesh.tailscale";
  const rawNodes = Array.isArray(config.proxies) ? config.proxies : [];
  const tailscaleNodeNames = new Set(
    rawNodes
      .filter((node) => node && isTailscaleNodeType(node.type) && typeof node.name === "string")
      .map((node) => node.name)
  );

  const allNames = [
    ...new Set(
      rawNodes
        .filter(
          (node) =>
            node &&
            typeof node.name === "string" &&
            !isTailscaleNodeType(node.type) &&
            (tailscaleMode !== "builtin" || node.name !== TAILSCALE_PROXY_NAME) &&
            node.name !== GCP_PROXY_NAME &&
            node.name !== GCP_DIRECT_PROXY_NAME &&
            !INFO.test(node.name)
        )
        .map((node) => node.name)
    )
  ];

  function isNormalAutoCandidateName(name) {
    return (
      typeof name === "string" &&
      (tailscaleMode !== "builtin" || name !== TAILSCALE_PROXY_NAME) &&
      !tailscaleNodeNames.has(name) &&
      name !== GCP_PROXY_NAME &&
      name !== GCP_DIRECT_PROXY_NAME &&
      !INFO.test(name) &&
      !isIpv6OnlyNode(name) &&
      !SPECIAL_TAG_NODE.test(name) &&
      !isUnicomOnly(name) &&
      getMultiplier(name) <= MAX_MULTIPLIER
    );
  }

  const normalAutoNames = allNames.filter(isNormalAutoCandidateName);

  // 4.2 通用服务候选节点基线（YouTube、GitHub、APNs 及 AI 候选基础）。
  //
  // 在 normalAutoNames 基础上进一步排除指定地区，即统一排除：
  // 纯 IPv6 / V6（放行 IPv6 双栈）
  // 无痕 / 宽频 / 边缘
  // 指定地区
  // 纯联通
  // 机场信息
  // 超过 3 倍
  //
  // 但允许香港。

  const generalServiceNames = normalAutoNames.filter((name) => !REMOTE_REGION.test(name));

  // 4.3 AI 专用节点。
  //
  // 在通用服务候选基础上进一步排除香港。
  //
  // ChatGPT、Claude 和 X/Grok 使用同一份基础候选列表，
  // 但测速网址彼此不同。

  const aiNames = generalServiceNames.filter((name) => !HK.test(name));

  // APNs 自动组只用名称标记为美国、日本、新加坡、香港的节点。
  const apnsNames = generalServiceNames.filter(
    (name) => US.test(name) || JAPAN.test(name) || SINGAPORE.test(name) || HK.test(name)
  );

  // 4.4 识别原配置是否已自带普通自动选择组，并筛选 Meta AI / Muse 与 Google 候选节点。
  //
  // 仅依据原配置 proxy-groups 是否存在同名“♻️ 自动选择”组区分 PAOLUZ 与云，不读取外部订阅来源。
  const AUTO_NAME = "♻️ 自动选择";
  const oldGroups = Array.isArray(config["proxy-groups"]) ? config["proxy-groups"] : [];
  const existingAuto = oldGroups.find((group) => group && group.name === AUTO_NAME);

  // Meta AI / Muse 只保留美国和新加坡节点。
  const metaNames = aiNames.filter((name) => US.test(name) || SINGAPORE.test(name));

  // 富途牛牛 / 老虎证券 / 嘉信理财按香港与新加坡分拆故障转移候选节点，并放开名称含“宽频”的港/新节点到 Brokers 手动备选列表。
  const brokerHkNames = generalServiceNames.filter((name) => HK.test(name));
  const brokerSgNames = generalServiceNames.filter((name) => SINGAPORE.test(name));
  const brokerBroadbandPool = allNames.filter(
    (name) =>
      BROADBAND_NODE.test(name) &&
      !EXCLUDED_BROKER_SPECIAL_TAG_NODE.test(name) &&
      !isIpv6OnlyNode(name) &&
      !isUnicomOnly(name) &&
      !REMOTE_REGION.test(name) &&
      getMultiplier(name) <= MAX_MULTIPLIER
  );
  const brokerBroadbandNames = [
    ...brokerBroadbandPool.filter((name) => HK.test(name)),
    ...brokerBroadbandPool.filter((name) => SINGAPORE.test(name))
  ];

  // Google 组已通过 aiNames 排除纯 IPv6 / V6（放行 IPv6 双栈）、无痕/宽频/边缘与香港节点。
  // 这里只能识别节点名称标签，无法判断未标注节点的真实出口协议。
  // 原配置自带“♻️ 自动选择”（PAOLUZ）时仅保留美国，否则（云）保留美国、日本、新加坡、台湾。
  const googleNames = aiNames.filter((name) =>
    existingAuto
      ? US.test(name)
      : US.test(name) || JAPAN.test(name) || SINGAPORE.test(name) || TAIWAN.test(name)
  );

  // ==========================================================
  // 第五层：创建服务自动测速组
  // ==========================================================

  /**
   * makeTestGroup()
   *
   * name：
   * 代理组名称。
   *
   * url：
   * 测速目标网址。
   *
   * names：
   * 经过筛选的候选节点数组。
   *
   * expectedStatus：
   * 认可的 HTTP 响应状态码。
   *
   * interval：
   * 测速周期。
   *
   * 当没有合格节点时，创建 REJECT 组。
   * 不会自动放宽筛选条件。
   */

  function makeTestGroup(name, url, names, expectedStatus, interval, tolerance = TEST_TOLERANCE) {
    if (names.length === 0) {
      return {
        name,
        type: "select",
        proxies: ["REJECT"]
      };
    }

    return {
      name,

      type: "url-test",

      proxies: names,

      url,

      interval,

      tolerance,

      timeout: TEST_TIMEOUT,

      "expected-status": expectedStatus,

      // 不活跃时允许跳过周期测速。
      lazy: true
    };
  }

  function makeFallbackGroup(name, url, proxies, expectedStatus, interval) {
    return {
      name,
      type: "fallback",
      proxies,
      url,
      interval,
      timeout: TEST_TIMEOUT,
      "expected-status": expectedStatus,
      lazy: true
    };
  }

  const gcpServer = typeof GCP_SS_SERVER === "string" ? GCP_SS_SERVER.trim() : "";
  const gcpPassword = typeof GCP_SS_PASSWORD === "string" ? GCP_SS_PASSWORD.trim() : "";
  const gcpCipher =
    typeof GCP_SS_CIPHER === "string" && GCP_SS_CIPHER.trim() !== ""
      ? GCP_SS_CIPHER.trim()
      : "2022-blake3-aes-128-gcm";
  const gcpPortNum = Number(GCP_SS_PORT);
  const gcpPort =
    Number.isInteger(gcpPortNum) && gcpPortNum > 0 && gcpPortNum <= 65535 ? gcpPortNum : 443;
  const gcpCustomDialer = typeof GCP_DIALER_PROXY === "string" ? GCP_DIALER_PROXY.trim() : "";
  const hasGcpRelay = gcpServer !== "" && gcpPassword !== "";

  const gcpRealityExplicitServer =
    typeof GCP_REALITY_SERVER === "string" ? GCP_REALITY_SERVER.trim() : "";
  const gcpRealityServer = gcpRealityExplicitServer !== "" ? gcpRealityExplicitServer : gcpServer;
  const gcpRealityPortNum = Number(GCP_REALITY_PORT);
  const gcpRealityPort =
    Number.isInteger(gcpRealityPortNum) && gcpRealityPortNum > 0 && gcpRealityPortNum <= 65535
      ? gcpRealityPortNum
      : 8443;
  const gcpRealityUuid = typeof GCP_REALITY_UUID === "string" ? GCP_REALITY_UUID.trim() : "";
  const gcpRealityPublicKey =
    typeof GCP_REALITY_PUBLIC_KEY === "string" ? GCP_REALITY_PUBLIC_KEY.trim() : "";
  const gcpRealityShortId =
    typeof GCP_REALITY_SHORT_ID === "string" ? GCP_REALITY_SHORT_ID.trim() : "";
  const gcpRealityServername =
    typeof GCP_REALITY_SERVERNAME === "string" && GCP_REALITY_SERVERNAME.trim() !== ""
      ? GCP_REALITY_SERVERNAME.trim()
      : "dl.google.com";
  const gcpRealityFlow =
    typeof GCP_REALITY_FLOW === "string" && GCP_REALITY_FLOW.trim() !== ""
      ? GCP_REALITY_FLOW.trim()
      : "xtls-rprx-vision";
  const gcpRealityFingerprint =
    typeof GCP_REALITY_FINGERPRINT === "string" && GCP_REALITY_FINGERPRINT.trim() !== ""
      ? GCP_REALITY_FINGERPRINT.trim()
      : "chrome";
  const hasGcpDirect =
    gcpRealityServer !== "" &&
    gcpRealityUuid !== "" &&
    gcpRealityPublicKey !== "" &&
    gcpRealityShortId !== "";

  const hasGcpExit = hasGcpRelay || hasGcpDirect;

  // 每项把策略组、测速目标、候选节点、规则集和静态兜底放在一起，
  // 避免新增服务时只加了分组或分流规则中的一部分。
  // YouTube_Auto 置于 AI 与 Google 规则之前，防止视频流量落入 GCP 出口。

  const serviceDefinitions = [
    {
      name: "APNs_Auto",
      url: "https://captive.apple.com/hotspot-detect.html",
      candidates: apnsNames,
      expectedStatus: SERVICE_STATUS,
      interval: SERVICE_TEST_INTERVAL,
      rules: [
        "DOMAIN-SUFFIX,push.apple.com",
        "DOMAIN-SUFFIX,push.apple.com.cn",
        "DOMAIN-SUFFIX,akadns.net",
        "DOMAIN-KEYWORD,apple.com.edgekey.net",
        "IP-CIDR,17.249.0.0/16,no-resolve",
        "IP-CIDR,17.252.0.0/16,no-resolve",
        "IP-CIDR,17.57.144.0/22,no-resolve",
        "IP-CIDR,17.188.128.0/18,no-resolve",
        "IP-CIDR,17.188.20.0/23,no-resolve",
        "IP-CIDR6,2620:149:a44::/48,no-resolve",
        "IP-CIDR6,2403:300:a42::/48,no-resolve",
        "IP-CIDR6,2403:300:a51::/48,no-resolve",
        "IP-CIDR6,2a01:b740:a42::/48,no-resolve"
      ]
    },

    {
      name: "YouTube_Auto",
      url: "https://www.youtube.com/",
      candidates: generalServiceNames,
      expectedStatus: SERVICE_STATUS,
      interval: SERVICE_TEST_INTERVAL,
      rules: [
        "DOMAIN-SUFFIX,youtube.com",
        "DOMAIN-SUFFIX,googlevideo.com",
        "DOMAIN-SUFFIX,ytimg.com",
        "DOMAIN-SUFFIX,youtu.be"
      ],
      ruleSets: [{ name: "proxynexus_youtube", file: "youtube.mrs" }]
    },

    {
      name: "ChatGPT_Auto",
      gcpGroup: "ChatGPT_GCP",
      target: hasGcpExit ? "ChatGPT_GCP" : null,
      url: "https://chatgpt.com/",
      candidates: aiNames,
      expectedStatus: SERVICE_STATUS,
      interval: SERVICE_TEST_INTERVAL,
      rules: [
        "DOMAIN-SUFFIX,openai.com",
        "DOMAIN-SUFFIX,chatgpt.com",
        "DOMAIN-SUFFIX,oaistatic.com",
        "DOMAIN-SUFFIX,oaiusercontent.com"
      ],
      ruleSets: [{ name: "proxynexus_openai", file: "openai.mrs" }]
    },

    {
      name: "Google_Auto",
      gcpGroup: "Google_GCP",
      url: "https://www.google.com/",
      candidates: googleNames,
      expectedStatus: SERVICE_STATUS,
      interval: SERVICE_TEST_INTERVAL,
      priorityTarget: hasGcpExit ? "Google_GCP" : null,
      priorityRules: [
        "DOMAIN-SUFFIX,gemini.google.com",
        "DOMAIN-SUFFIX,aistudio.google.com",
        "DOMAIN-SUFFIX,makersuite.googleapis.com",
        "DOMAIN-SUFFIX,bard.google.com",
        "DOMAIN-SUFFIX,deepmind.google",
        "DOMAIN-SUFFIX,antigravity.google",
        "DOMAIN-SUFFIX,antigravity.google.com",
        "DOMAIN-SUFFIX,antigravity-unleash.goog",
        "DOMAIN-SUFFIX,generativelanguage.googleapis.com",
        "DOMAIN-SUFFIX,cloudcode-pa.googleapis.com",
        "DOMAIN-SUFFIX,daily-cloudcode-pa.googleapis.com",
        "DOMAIN-SUFFIX,aicode.googleapis.com",
        "DOMAIN-SUFFIX,businessaicode.googleapis.com",
        "DOMAIN-SUFFIX,cloudaicompanion.googleapis.com",
        "DOMAIN-SUFFIX,jetski-webchannel.googleapis.com",
        "DOMAIN,oauth2.googleapis.com",
        "DOMAIN,www.google.com",
        "DOMAIN,google.com",
        "DOMAIN,www.google.com.hk",
        "DOMAIN,google.com.hk",
        "DOMAIN-SUFFIX,accounts.google.com",
        "DOMAIN-SUFFIX,consent.google.com",
        "DOMAIN-SUFFIX,myaccount.google.com",
        "DOMAIN-SUFFIX,families.google.com",
        "DOMAIN-SUFFIX,passwords.google.com",
        "DOMAIN-SUFFIX,recaptcha.google.com",
        "DOMAIN,accountsettings-pa.googleapis.com",
        "DOMAIN,people-pa.googleapis.com",
        "DOMAIN,android.apis.google.com",
        "DOMAIN,android.clients.google.com",
        "DOMAIN-SUFFIX,one.google.com",
        "DOMAIN,subscriptionsmanagement-pa.googleapis.com",
        "DOMAIN,subscriptionsmobile-pa.googleapis.com",
        "DOMAIN,payments-pa.googleapis.com",
        "DOMAIN-SUFFIX,payments.google.com"
      ],
      priorityRuleSets: [{ name: "proxynexus_gemini", file: "google-gemini.mrs" }],
      rules: ["DOMAIN-SUFFIX,google.com", "DOMAIN-SUFFIX,google.com.hk"],
      ruleSets: [{ name: "proxynexus_google", file: "google.mrs" }]
    },

    {
      name: "Claude_Auto",
      gcpGroup: "Claude_GCP",
      target: hasGcpExit ? "Claude_GCP" : null,
      url: "https://claude.ai/",
      candidates: aiNames,
      expectedStatus: SERVICE_STATUS,
      interval: SERVICE_TEST_INTERVAL,
      rules: ["DOMAIN-SUFFIX,claude.ai", "DOMAIN-SUFFIX,anthropic.com"],
      ruleSets: [{ name: "proxynexus_anthropic", file: "anthropic.mrs" }]
    },

    {
      name: "SpaceX_Auto",
      url: "https://x.com/",
      candidates: aiNames,
      expectedStatus: SERVICE_STATUS,
      interval: SERVICE_TEST_INTERVAL,
      rules: [
        "DOMAIN-SUFFIX,grok.com",
        "DOMAIN-SUFFIX,x.ai",
        "DOMAIN-SUFFIX,grok.x.com",
        "DOMAIN-SUFFIX,x.com",
        "DOMAIN-SUFFIX,twitter.com",
        "DOMAIN-SUFFIX,twimg.com",
        "DOMAIN-SUFFIX,t.co"
      ],
      ruleSets: [
        { name: "proxynexus_xai", file: "xai.mrs" },
        { name: "proxynexus_x", file: "x.mrs" },
        { name: "proxynexus_twitter", file: "twitter.mrs" }
      ]
    },

    {
      name: "Meta_Auto",
      gcpGroup: "Muse_GCP",
      gcpUrl: "https://muse.ai/",
      url: "https://meta.ai/",
      candidates: metaNames,
      expectedStatus: SERVICE_STATUS,
      interval: SERVICE_TEST_INTERVAL,
      priorityTarget: hasGcpExit ? "Muse_GCP" : null,
      priorityRules: ["DOMAIN-SUFFIX,muse.ai"],
      rules: ["DOMAIN-SUFFIX,meta.ai"],
      ruleSets: [
        { name: "proxynexus_meta_facebook", file: "facebook.mrs" },
        { name: "proxynexus_meta_instagram", file: "instagram.mrs" },
        { name: "proxynexus_meta_threads", file: "threads.mrs" },
        { name: "proxynexus_meta_whatsapp", file: "whatsapp.mrs" },
        { name: "proxynexus_meta_messenger", file: "messenger.mrs" },
        { name: "proxynexus_meta", file: "meta.mrs" },
        { name: "proxynexus_meta_oculus", file: "oculus.mrs" }
      ]
    },

    {
      name: "GitHub_Auto",
      url: "https://github.com/",
      candidates: generalServiceNames,
      expectedStatus: SERVICE_STATUS,
      interval: SERVICE_TEST_INTERVAL,
      rules: ["DOMAIN-SUFFIX,github.com", "DOMAIN-SUFFIX,githubusercontent.com"],
      ruleSets: [{ name: "proxynexus_github", file: "github.mrs" }]
    },

    {
      name: "Brokers",
      type: "select",
      subGroupType: "fallback",
      url: "https://www.futuhk.com/",
      expectedStatus: SERVICE_STATUS,
      interval: NORMAL_TEST_INTERVAL,
      subGroups: [
        { name: "Brokers_HK", candidates: brokerHkNames },
        { name: "Brokers_SG", candidates: brokerSgNames }
      ],
      extraCandidates: brokerBroadbandNames,
      rules: [
        "DOMAIN-SUFFIX,futunn.com",
        "DOMAIN-SUFFIX,futu5.com",
        "DOMAIN-SUFFIX,futuhk.com",
        "DOMAIN-SUFFIX,futuhongkong.com",
        "DOMAIN-SUFFIX,futusg.com",
        "DOMAIN-SUFFIX,futu.cn",
        "DOMAIN-SUFFIX,futu.com",
        "DOMAIN-SUFFIX,futu.hk",
        "DOMAIN-SUFFIX,futu0.com",
        "DOMAIN-SUFFIX,futu1.com",
        "DOMAIN-SUFFIX,futu2.com",
        "DOMAIN-SUFFIX,futu3.com",
        "DOMAIN-SUFFIX,futu4.com",
        "DOMAIN-SUFFIX,futu6.com",
        "DOMAIN-SUFFIX,futu7.com",
        "DOMAIN-SUFFIX,futu8.com",
        "DOMAIN-SUFFIX,futu9.com",
        "DOMAIN-SUFFIX,futuinc.com",
        "DOMAIN-SUFFIX,futubull.cn",
        "DOMAIN-SUFFIX,futuchain.com",
        "DOMAIN-SUFFIX,futuholdings.com",
        "DOMAIN-SUFFIX,futustatic.com",
        "DOMAIN-SUFFIX,fututrade.com",
        "DOMAIN-SUFFIX,fututrustee.com",
        "DOMAIN-SUFFIX,futubos.com",
        "DOMAIN-SUFFIX,futuie.com",
        "DOMAIN-SUFFIX,futuhainan.com",
        "DOMAIN-SUFFIX,ftesop.com",
        "DOMAIN-SUFFIX,futuapp.com",
        "DOMAIN-SUFFIX,moomoo.com",
        "DOMAIN-SUFFIX,moomooapp.com",
        "DOMAIN-SUFFIX,moomoocn.com",
        "DOMAIN-SUFFIX,moomoo.com.hk",
        "DOMAIN-SUFFIX,moomoobull.com",
        "DOMAIN,collect.us.moomoocrypto.com",
        "DOMAIN-SUFFIX,itiger.com",
        "DOMAIN-SUFFIX,itigerup.com",
        "DOMAIN-SUFFIX,laohu8.com",
        "DOMAIN-SUFFIX,tigerbrokers.com",
        "DOMAIN-SUFFIX,tigerbrokers.com.sg",
        "DOMAIN-SUFFIX,tigerbrokers.com.hk",
        "DOMAIN-SUFFIX,tigerbrokers.net",
        "DOMAIN-SUFFIX,tigerbrokers.nz",
        "DOMAIN-SUFFIX,tigerfintech.com",
        "DOMAIN-SUFFIX,tigersecurities.com",
        "DOMAIN-SUFFIX,itigertrader.com",
        "DOMAIN-SUFFIX,tigertrader.app",
        "DOMAIN-SUFFIX,tradeup.com",
        "DOMAIN-SUFFIX,zhijianfengyi.cn",
        "DOMAIN-SUFFIX,zhijianfengyi.com",
        "DOMAIN-SUFFIX,schwab.com",
        "DOMAIN-SUFFIX,schwab.com.cn",
        "DOMAIN-SUFFIX,schwab.com.hk",
        "DOMAIN-SUFFIX,schwab.com.sg",
        "DOMAIN-SUFFIX,schwab.co.uk",
        "DOMAIN-SUFFIX,schwabapi.com",
        "DOMAIN-SUFFIX,schwabcdn.com",
        "DOMAIN-SUFFIX,schwabbank.com",
        "DOMAIN-SUFFIX,schwabinstitutional.com",
        "DOMAIN-SUFFIX,schwabmoneywise.com",
        "DOMAIN-SUFFIX,schwabfunds.com",
        "DOMAIN-SUFFIX,schwabrt.com",
        "DOMAIN-SUFFIX,aboutschwab.com",
        "DOMAIN-SUFFIX,schwabassetmanagement.com",
        "DOMAIN-SUFFIX,schwabplan.com",
        "DOMAIN-SUFFIX,thinkorswim.com",
        "DOMAIN-SUFFIX,tdameritrade.com",
        "IP-CIDR,162.93.0.0/16,no-resolve"
      ],
      ruleSets: [
        { name: "proxynexus_futu", file: "futu.mrs" },
        { name: "proxynexus_itiger", file: "itiger.mrs" },
        { name: "proxynexus_schwab", file: "schwab.mrs" }
      ]
    }
  ];

  const dedicatedGroups = [];
  serviceDefinitions.forEach((service) => {
    if (service.type === "select" && Array.isArray(service.subGroups)) {
      const activeSubGroups = service.subGroups.filter((sub) => sub.candidates.length > 0);
      const allSingleCandidates = [
        ...new Set([
          ...service.subGroups.flatMap((sub) => sub.candidates),
          ...(Array.isArray(service.extraCandidates) ? service.extraCandidates : [])
        ])
      ];
      const selectProxies =
        activeSubGroups.length > 0 || allSingleCandidates.length > 0
          ? [...activeSubGroups.map((sub) => sub.name), ...allSingleCandidates]
          : ["REJECT"];
      dedicatedGroups.push({
        name: service.name,
        type: "select",
        proxies: [...new Set(selectProxies)]
      });
      activeSubGroups.forEach((sub) => {
        const subType = sub.type || service.subGroupType || "url-test";
        dedicatedGroups.push(
          subType === "fallback"
            ? makeFallbackGroup(
                sub.name,
                service.url,
                sub.candidates,
                service.expectedStatus,
                service.interval
              )
            : makeTestGroup(
                sub.name,
                service.url,
                sub.candidates,
                service.expectedStatus,
                service.interval
              )
        );
      });
      return;
    }

    dedicatedGroups.push(
      makeTestGroup(
        service.name,
        service.url,
        service.candidates,
        service.expectedStatus,
        service.interval
      )
    );
  });

  // ==========================================================
  // 第六层：处理普通“♻️ 自动选择”
  // ==========================================================
  //
  // 这是本次针对“云”订阅优化的重点。
  //
  // 云：
  // 没有自动选择 → 创建一个。
  //
  // PAOLUZ：
  // 已经有自动选择 → 保留原组位置与测速参数，按统一规则过滤其静态节点名单。
  //
  // 不根据机场名字硬编码判断，
  // 而是检查当前配置中是否已经存在自动组。

  // 6.1 获取机场原有的代理组。
  // 删除与我们专用组同名的旧定义，
  // 避免重复创建。

  // 清理已合并或已切换为按服务拆分容灾组的旧名称，避免反复覆写时残留重复组。
  const retiredGroupNames = [
    "Gemini_Auto",
    "Grok_Auto",
    "X_Auto",
    "Muse_Auto",
    "X_Grok_Auto",
    "AI_GCP_Exit",
    "GCP_出口",
    "GCP_优选",
    "GCP_前置",
    "GCP_前置_自动"
  ];

  const dedicatedNames = new Set([
    ...dedicatedGroups.map((group) => group.name),
    ...serviceDefinitions.flatMap((service) =>
      Array.isArray(service.subGroups) ? service.subGroups.map((sub) => sub.name) : []
    ),
    ...serviceDefinitions.map((service) => service.gcpGroup).filter(Boolean),
    ...retiredGroupNames,
    GCP_EXIT_GROUP_NAME,
    GCP_BEST_GROUP_NAME,
    GCP_RELAY_GROUP_NAME,
    GCP_RELAY_AUTO_GROUP_NAME
  ]);

  const keptGroups = oldGroups.filter((group) => group && !dedicatedNames.has(group.name));

  // 6.2 复用第四层检查结果 existingAuto，避免重复扫描原策略组。
  // AUTO_NAME 不在 dedicatedNames 中，因此 keptGroups 中会保留它。
  // 若原配置测速地址使用已知明文 HTTP generate_204，则自动升级为 HTTPS。

  const PLAINTEXT_TEST_URL =
    /^http:\/\/((?:www\.)?gstatic\.com\/generate_204|cp\.cloudflare\.com\/generate_204)(?:[?#].*)?$/i;

  /**
   * 将已知明文 HTTP generate_204 测速地址升级为 HTTPS，
   * 避免 Mihomo 开启统一延迟（连续两次 HEAD 请求）时因明文测速异常报错弹窗。
   */
  function upgradePlaintextTestUrl(url) {
    if (typeof url !== "string") {
      return url;
    }

    const trimmed = url.trim();
    if (PLAINTEXT_TEST_URL.test(trimmed)) {
      return trimmed.replace(/^http:\/\//i, "https://");
    }

    return url;
  }

  keptGroups.forEach((group) => {
    if (typeof group.url === "string") {
      group.url = upgradePlaintextTestUrl(group.url);
    }
  });

  if (
    config["proxy-providers"] &&
    typeof config["proxy-providers"] === "object" &&
    !Array.isArray(config["proxy-providers"])
  ) {
    Object.values(config["proxy-providers"]).forEach((provider) => {
      if (
        provider &&
        typeof provider === "object" &&
        !Array.isArray(provider) &&
        provider["health-check"] &&
        typeof provider["health-check"] === "object" &&
        !Array.isArray(provider["health-check"]) &&
        typeof provider["health-check"].url === "string"
      ) {
        provider["health-check"].url = upgradePlaintextTestUrl(provider["health-check"].url);
      }
    });
  }

  const addedGroups = [];

  if (!existingAuto) {
    // 当前机场没有“♻️ 自动选择”。
    //
    // 为云订阅建立一个自动测速组，按节点名称排除：
    // - 机场信息类节点
    // - 纯 IPv6 / V6 节点（放行 IPv6 双栈）
    // - 无痕 / 宽频 / 边缘节点
    // - 纯联通节点（保留移动、电信、三网优化）
    // - 超过 MAX_MULTIPLIER（3 倍）的节点
    // 不限制地区（香港等地区均保留）。
    //
    // 使用 NORMAL_TEST_INTERVAL（600 秒 / 10 分钟）周期与 lazy 模式，
    // 尽量降低后台测速频率。

    addedGroups.push(
      makeTestGroup(
        AUTO_NAME,
        "https://www.gstatic.com/generate_204",
        normalAutoNames,
        "204",
        NORMAL_TEST_INTERVAL
      )
    );
  } else if (Array.isArray(existingAuto.proxies) && existingAuto.proxies.length > 0) {
    // 原配置已自带“♻️ 自动选择”（如 PAOLUZ）：
    // 保留原组位置与测速参数（已知明文 http:// 测速地址已在上方升级为 https://），
    // 并按与“云”一致的规则过滤静态节点名单（不展开 proxy-providers / use）。
    const filteredAutoProxies = [
      ...new Set(existingAuto.proxies.filter((name) => isNormalAutoCandidateName(name)))
    ];
    const hasProviderUse = Array.isArray(existingAuto.use) && existingAuto.use.length > 0;

    if (filteredAutoProxies.length > 0) {
      existingAuto.proxies = filteredAutoProxies;
    } else if (hasProviderUse) {
      delete existingAuto.proxies;
    } else {
      existingAuto.type = "select";
      existingAuto.proxies = ["REJECT"];
      delete existingAuto.url;
      delete existingAuto.interval;
      delete existingAuto.tolerance;
      delete existingAuto.timeout;
      delete existingAuto["expected-status"];
      delete existingAuto.lazy;
    }
  }

  // ==========================================================
  // 第七层：合并所有代理组
  // ==========================================================
  //
  // 最终顺序：
  //
  // ① 启用 GCP 出口时的 GCP_Exit / GCP_Exit_Auto、按服务 fallback 容灾组与 GCP_Relay / GCP_Relay_Auto 组
  // ② 各服务专用组
  // ③ 原机场的所有其他代理组
  // ④ 仅在缺失时新增的普通自动组
  //
  // 云新建的自动组排在底部，
  // 但可以从“手动选择”内部直接选到它。

  const manualGroup = keptGroups.find(
    (group) =>
      group.type === "select" && typeof group.name === "string" && group.name.includes("手动选择")
  );

  // 规则集下载优先走“手动选择”；若订阅无同名组（例如 PAOLUZ 主组为“🦊 PAOLUZ”），
  // 则回退到原配置首个可用的代理 select 组，避免退回 DIRECT 导致直连 GitHub 拉取失败。
  // 不直接把 url-test 组作为规则集下载代理；Mihomo 曾报告该用法会拉取失败。
  const allNameSet = new Set(allNames);
  const NON_PROXY_SELECT =
    /广告|拦截|屏蔽|拒|阻断|直连|绕过|国内|白名单|黑名单|Block|Reject|Direct|AdBlock|Hijacking/i;
  const BUILTIN_NON_PROXY_TARGETS = new Set(["DIRECT", "REJECT", "REJECT-DROP", "PASS"]);

  function isUsableProxySelectGroup(group) {
    return (
      group &&
      group.type === "select" &&
      typeof group.name === "string" &&
      group.name.trim() !== "" &&
      !NON_PROXY_SELECT.test(group.name) &&
      Array.isArray(group.proxies) &&
      group.proxies.length > 0 &&
      !BUILTIN_NON_PROXY_TARGETS.has(group.proxies[0])
    );
  }

  const ruleProviderProxyGroup =
    manualGroup ||
    keptGroups.find(
      (group) =>
        isUsableProxySelectGroup(group) &&
        group.proxies.some((item) => item === AUTO_NAME || allNameSet.has(item))
    ) ||
    keptGroups.find((group) => isUsableProxySelectGroup(group));

  const RULE_PROVIDER_PROXY = ruleProviderProxyGroup ? ruleProviderProxyGroup.name : "DIRECT";

  if (manualGroup && !existingAuto) {
    const choices = Array.isArray(manualGroup.proxies) ? manualGroup.proxies : [];

    manualGroup.proxies = [AUTO_NAME, ...choices.filter((name) => name !== AUTO_NAME)];
  }

  const gcpGroups = [];
  if (hasGcpExit) {
    const existingProxyNames = new Set(
      rawNodes
        .filter((node) => node && typeof node.name === "string")
        .map((node) => node.name)
    );
    const addedGcpProxies = [];

    if (hasGcpDirect && !existingProxyNames.has(GCP_DIRECT_PROXY_NAME)) {
      addedGcpProxies.push({
        name: GCP_DIRECT_PROXY_NAME,
        type: "vless",
        server: gcpRealityServer,
        port: gcpRealityPort,
        uuid: gcpRealityUuid,
        flow: gcpRealityFlow,
        network: "tcp",
        tls: true,
        udp: true,
        servername: gcpRealityServername,
        "client-fingerprint": gcpRealityFingerprint,
        "reality-opts": {
          "public-key": gcpRealityPublicKey,
          "short-id": gcpRealityShortId
        }
      });
    }

    if (hasGcpRelay && !existingProxyNames.has(GCP_PROXY_NAME)) {
      const gcpDialerProxy = gcpCustomDialer !== "" ? gcpCustomDialer : GCP_RELAY_GROUP_NAME;
      addedGcpProxies.push({
        name: GCP_PROXY_NAME,
        type: "ss",
        server: gcpServer,
        port: gcpPort,
        cipher: gcpCipher,
        password: gcpPassword,
        udp: true,
        "dialer-proxy": gcpDialerProxy
      });
    }

    if (addedGcpProxies.length > 0) {
      config.proxies = [...rawNodes, ...addedGcpProxies];
    }

    const availableGcpExits = [
      ...(hasGcpDirect ? [GCP_DIRECT_PROXY_NAME] : []),
      ...(hasGcpRelay ? [GCP_PROXY_NAME] : [])
    ];
    let gcpPrimaryTarget = availableGcpExits[0];

    if (availableGcpExits.length > 1) {
      gcpPrimaryTarget = GCP_EXIT_GROUP_NAME;
      gcpGroups.push({
        name: GCP_EXIT_GROUP_NAME,
        type: "select",
        proxies: [GCP_BEST_GROUP_NAME, ...availableGcpExits]
      });
      gcpGroups.push(
        makeTestGroup(
          GCP_BEST_GROUP_NAME,
          "https://www.gstatic.com/generate_204",
          availableGcpExits,
          "204",
          GCP_FALLBACK_INTERVAL,
          GCP_BEST_TOLERANCE
        )
      );
    }

    serviceDefinitions
      .filter((service) => service.gcpGroup)
      .forEach((service) => {
        gcpGroups.push(
          makeFallbackGroup(
            service.gcpGroup,
            service.gcpUrl || service.url,
            [gcpPrimaryTarget, service.name],
            service.expectedStatus,
            GCP_FALLBACK_INTERVAL
          )
        );
      });

    if (hasGcpRelay && gcpCustomDialer === "") {
      const relayNodeNames = normalAutoNames.length > 0 ? normalAutoNames : allNames;
      const relayAutoNames = generalServiceNames.filter(
        (name) => US.test(name) || JAPAN.test(name)
      );
      const relayChoices = [
        ...(relayAutoNames.length > 0 ? [GCP_RELAY_AUTO_GROUP_NAME] : []),
        ...(relayNodeNames.length === 0 && ruleProviderProxyGroup
          ? [ruleProviderProxyGroup.name]
          : []),
        AUTO_NAME,
        ...relayNodeNames.filter(
          (name) =>
            name !== AUTO_NAME &&
            name !== GCP_PROXY_NAME &&
            name !== GCP_DIRECT_PROXY_NAME &&
            name !== GCP_RELAY_AUTO_GROUP_NAME
        )
      ];
      gcpGroups.push({
        name: GCP_RELAY_GROUP_NAME,
        type: "select",
        proxies: [...new Set(relayChoices)]
      });

      if (relayAutoNames.length > 0) {
        gcpGroups.push(
          makeTestGroup(
            GCP_RELAY_AUTO_GROUP_NAME,
            "https://www.gstatic.com/generate_204",
            relayAutoNames,
            "204",
            SERVICE_TEST_INTERVAL
          )
        );
      }
    }
  }

  config["proxy-groups"] = [...gcpGroups, ...dedicatedGroups, ...keptGroups, ...addedGroups];

  // ==========================================================
  // 第八层：服务域名分流
  // ==========================================================
  //
  // 专用规则放在机场原有规则前面，
  // 优先命中我们自己创建的自动组。
  //
  // Google 与 Gemini、X 与 Grok 共用各自的策略组，
  // 远程规则集和静态兜底规则都指向同一组。
  //
  // 主要服务的扩展域名由 MetaCubeX MRS 规则集维护，
  // 优先经“手动选择”或原配置首个可用代理 select 组下载；每天检查更新。
  // 少量核心域名保留静态兜底，规则集暂时不可用时仍可路由。
  // 最终仍应检查客户端生成的有效配置和连接记录。

  const existingRuleProviders = config["rule-providers"];
  const addedRuleProviders = {};

  const serviceRules = [];

  function appendServiceRule(rule, targetGroup) {
    const ruleParts = rule.split(",");
    serviceRules.push(
      [ruleParts[0], ruleParts[1], targetGroup, ...ruleParts.slice(2)].join(",")
    );
  }

  function appendServiceRuleSet(ruleSet, targetGroup) {
    addedRuleProviders[ruleSet.name] = {
      type: "http",
      behavior: "domain",
      format: "mrs",
      url: RULE_PROVIDER_BASE_URL + "/" + ruleSet.file,
      interval: RULE_PROVIDER_INTERVAL,
      proxy: RULE_PROVIDER_PROXY
    };

    serviceRules.push("RULE-SET," + ruleSet.name + "," + targetGroup);
  }

  serviceDefinitions.forEach((service) => {
    const priorityTarget = service.priorityTarget || service.name;
    const defaultTarget = service.target || service.name;

    (service.priorityRules || []).forEach((rule) => appendServiceRule(rule, priorityTarget));
    (service.priorityRuleSets || []).forEach((ruleSet) =>
      appendServiceRuleSet(ruleSet, priorityTarget)
    );
    (service.rules || []).forEach((rule) => appendServiceRule(rule, defaultTarget));
    (service.ruleSets || []).forEach((ruleSet) => appendServiceRuleSet(ruleSet, defaultTarget));
  });

  config["rule-providers"] = {
    ...(existingRuleProviders && typeof existingRuleProviders === "object"
      ? existingRuleProviders
      : {}),
    ...addedRuleProviders
  };

  // ==========================================================
  // 8.1 Tailscale：按 TAILSCALE_MODE 分模式处理
  // ==========================================================
  //
  // - "none"（默认）：跳过全部 Tailscale 注入与排除，仅保留服务分流（适用于分享与 FlClash 0.9.6+ 原生开关）。
  // - "direct"：生成官方 Tailscale App 直连规则并追加 tun.route-exclude-address / fake-ip-filter。
  // - "builtin"：追加 Mihomo 内置 type: tailscale 节点，并配置 MagicDNS（ts://Tailscale）、Hosts 与前置规则。

  let tailscaleRules = [];

  if (tailscaleMode === "direct") {
    tailscaleRules = [
      "IP-CIDR,100.64.0.0/10,DIRECT,no-resolve",
      "IP-CIDR6,fd7a:115c:a1e0::/48,DIRECT,no-resolve",
      "DOMAIN-SUFFIX,ts.net,DIRECT",
      "PROCESS-NAME,io.tailscale.ipn.macsys.network-extension,DIRECT",
      "PROCESS-NAME,IPNExtension,DIRECT",
      "PROCESS-NAME,Tailscale,DIRECT",
      "PROCESS-NAME,tailscaled,DIRECT"
    ];

    const tailscaleExcludeCidrs = ["100.64.0.0/10", "fd7a:115c:a1e0::/48"];

    if (config.tun && typeof config.tun === "object" && !Array.isArray(config.tun)) {
      const existingExcludes = Array.isArray(config.tun["route-exclude-address"])
        ? config.tun["route-exclude-address"]
        : [];

      config.tun["route-exclude-address"] = [
        ...new Set([...existingExcludes, ...tailscaleExcludeCidrs])
      ];
    }

    if (
      config.dns &&
      typeof config.dns === "object" &&
      !Array.isArray(config.dns) &&
      (!config.dns["fake-ip-filter-mode"] || config.dns["fake-ip-filter-mode"] === "blacklist")
    ) {
      const existingFakeIpFilters = Array.isArray(config.dns["fake-ip-filter"])
        ? config.dns["fake-ip-filter"]
        : [];

      config.dns["fake-ip-filter"] = [...new Set([...existingFakeIpFilters, "+.ts.net"])];
    }
  } else if (tailscaleMode === "builtin") {
    const tailscaleExcludeSet = new Set(["100.64.0.0/10", "fd7a:115c:a1e0::/48"]);
    const tailscaleAuthKey =
      typeof TAILSCALE_AUTH_KEY === "string" ? TAILSCALE_AUTH_KEY.trim() : "";
    const existingProxies = Array.isArray(config.proxies) ? config.proxies : [];
    const hasTailscaleProxy = existingProxies.some(
      (node) => node && node.name === TAILSCALE_PROXY_NAME
    );

    if (!hasTailscaleProxy) {
      const tailscaleProxy = {
        name: TAILSCALE_PROXY_NAME,
        type: "tailscale",
        hostname: TAILSCALE_HOSTNAME,
        ephemeral: false,
        udp: true
      };
      if (tailscaleAuthKey !== "") {
        tailscaleProxy["auth-key"] = tailscaleAuthKey;
      }

      config.proxies = [...existingProxies, tailscaleProxy];
    } else {
      config.proxies = existingProxies;
    }

    if (TAILSCALE_USE_MAGIC_DNS) {
      if (!config.dns || typeof config.dns !== "object" || Array.isArray(config.dns)) {
        config.dns = {};
      }
      config.dns.enable = true;

      const existingPolicy =
        config.dns["nameserver-policy"] &&
        typeof config.dns["nameserver-policy"] === "object" &&
        !Array.isArray(config.dns["nameserver-policy"])
          ? config.dns["nameserver-policy"]
          : {};

      // 必须将 "+.ts.net" 放在原 nameserver-policy 之前：
      // 机场常带有 geosite:...,private -> [119.29.29.29, 223.5.5.5, system]，而上游 geosite:private
      // 包含 ts.net，若排在前面会抢先拦截 *.ts.net 发往公网/系统 DNS，导致 ts://Tailscale 无法命中。
      const nextPolicy = {
        "+.ts.net": "ts://" + TAILSCALE_PROXY_NAME
      };
      Object.entries(existingPolicy).forEach(([key, value]) => {
        if (key !== "+.ts.net") {
          nextPolicy[key] = value;
        }
      });
      config.dns["nameserver-policy"] = nextPolicy;
    }

    const normalizedTailscaleHosts = {};
    if (TAILSCALE_HOSTS && typeof TAILSCALE_HOSTS === "object" && !Array.isArray(TAILSCALE_HOSTS)) {
      Object.entries(TAILSCALE_HOSTS).forEach(([domain, target]) => {
        const cleanDomain = typeof domain === "string" ? domain.trim() : "";
        if (!cleanDomain) {
          return;
        }
        if (typeof target === "string") {
          const cleanTarget = target.trim();
          if (cleanTarget) {
            normalizedTailscaleHosts[cleanDomain] = cleanTarget;
          }
          return;
        }
        if (Array.isArray(target)) {
          const cleanList = target
            .filter((item) => typeof item === "string")
            .map((item) => item.trim())
            .filter(Boolean);
          if (cleanList.length === 1) {
            normalizedTailscaleHosts[cleanDomain] = cleanList[0];
          } else if (cleanList.length > 1) {
            normalizedTailscaleHosts[cleanDomain] = cleanList;
          }
        }
      });
    }

    if (Object.keys(normalizedTailscaleHosts).length > 0) {
      if (!config.dns || typeof config.dns !== "object" || Array.isArray(config.dns)) {
        config.dns = {};
      }
      config.dns.enable = true;
      config.dns["use-hosts"] = true;

      const existingHosts =
        config.hosts && typeof config.hosts === "object" && !Array.isArray(config.hosts)
          ? config.hosts
          : {};

      config.hosts = {
        ...existingHosts,
        ...normalizedTailscaleHosts
      };
    }

    // 避免 controlplane.tailscale.com / DERP 等控制面域名在 fake-ip 模式下被解析为 198.18.x.x 假 IP，
    // 导致 tsnet LookupHook -> SystemDialer 拨号假 IP 超时。
    if (
      config.dns &&
      typeof config.dns === "object" &&
      !Array.isArray(config.dns) &&
      (!config.dns["fake-ip-filter-mode"] || config.dns["fake-ip-filter-mode"] === "blacklist")
    ) {
      const existingFakeIpFilters = Array.isArray(config.dns["fake-ip-filter"])
        ? config.dns["fake-ip-filter"]
        : [];
      const tailscaleFakeIpFilters = ["+.tailscale.com", "+.tailscale.io"];
      if (TAILSCALE_USE_MAGIC_DNS) {
        tailscaleFakeIpFilters.push("+.ts.net");
      }

      config.dns["fake-ip-filter"] = [
        ...new Set([...existingFakeIpFilters, ...tailscaleFakeIpFilters])
      ];
    }

    if (
      config.tun &&
      typeof config.tun === "object" &&
      !Array.isArray(config.tun) &&
      Array.isArray(config.tun["route-exclude-address"])
    ) {
      config.tun["route-exclude-address"] = config.tun["route-exclude-address"].filter(
        (cidr) => !tailscaleExcludeSet.has(cidr)
      );
    }

    tailscaleRules = [
      "DOMAIN-SUFFIX,ts.net," + TAILSCALE_PROXY_NAME,
      "IP-CIDR,100.64.0.0/10," + TAILSCALE_PROXY_NAME + ",no-resolve",
      "IP-CIDR6,fd7a:115c:a1e0::/48," + TAILSCALE_PROXY_NAME + ",no-resolve"
    ];
  }

  // ==========================================================
  // 8.2 默认开启域名嗅探（Sniffer）
  // ==========================================================
  //
  // 仅在原配置未启用 sniffer 时补齐默认配置，
  // 防止 TUN 模式下未携带域名的纯 IP 连接绕过域名规则。

  const existingSniffer =
    config.sniffer && typeof config.sniffer === "object" && !Array.isArray(config.sniffer)
      ? config.sniffer
      : null;

  if (!existingSniffer || existingSniffer.enable !== true) {
    config.sniffer = {
      enable: true,
      "force-dns-mapping": true,
      "parse-pure-ip": true,
      "override-destination": true,
      sniff: {
        HTTP: {
          ports: ["80", "8080-8880"],
          "override-destination": true
        },
        TLS: {
          ports: ["443", "8443"]
        },
        QUIC: {
          ports: ["443", "8443"]
        }
      },
      "skip-domain": ["Mijia Cloud", "+.push.apple.com"]
    };
  }

  // ==========================================================
  // 8.3 合并最终分流规则
  // ==========================================================
  //
  // 优先级：
  //
  // ① Tailscale 规则（仅 TAILSCALE_MODE 为 "direct" 或 "builtin" 时前置；"none" 模式不插入）
  // ② APNs / YouTube / ChatGPT / Google（含 Gemini 与 Antigravity） / Claude / X（含 Grok） / Meta（含 Muse） / GitHub / Brokers（富途、老虎与嘉信理财）
  // ③ 机场原有规则
  //
  // Mihomo 从上到下依次匹配规则。

  const originalRules = Array.isArray(config.rules) ? config.rules : [];
  const tailscaleRuleKeys = new Set(tailscaleRules.map((rule) => rule.replace(/\s+/g, "")));
  const dedupedOriginalRules = originalRules.filter(
    (rule) => typeof rule !== "string" || !tailscaleRuleKeys.has(rule.replace(/\s+/g, ""))
  );

  config.rules = [
    ...new Set([...tailscaleRules, ...serviceRules, ...dedupedOriginalRules])
  ];

  // ==========================================================
  // 第九层：返回最终配置
  // ==========================================================

  return config;
}
