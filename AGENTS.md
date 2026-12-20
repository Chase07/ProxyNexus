# AGENTS.md

## 项目说明

- 项目用途：维护 Clash / Mihomo 通用扩展脚本，为常用服务生成测速组、静态分流规则和远程 rule-provider。
- 主要入口：[`proxynexus.js`](proxynexus.js)（单一核心脚本，通过顶部 `TAILSCALE_MODE` 切换 `"none"` / `"direct"` / `"ts"` 三种 Tailscale 处理模式），通过 `main(config)` 修改并返回配置。
- 项目说明和服务规则清单：[`README.md`](README.md)。具体服务、筛选条件或上游规则有变更时，检查并同步更新 README。

## 工作方式

- 默认使用中文沟通和编写说明；技术名词、命令、文件路径及代码标识保持原文。
- 修改前阅读本文件、README 中相关说明及对应脚本代码；同时遵守目标目录内更具体的规则。
- 只修改完成用户目标所需内容，遵循现有脚本结构，不做无关重构。
- 保持 `proxynexus.js` 为仓库唯一核心脚本（默认 `TAILSCALE_MODE = "none"` 且不含私有凭据，可直接用于公开分享），不再按设备拆分成多份重复脚本；`TAILSCALE_MODE` 取值（`"none"` / `"direct"` / `"ts"`）、`proxynexus-serve` 路由后缀（`proxynexus.js` / `proxynexus_direct.js` / `proxynexus_ts.js`）与文档命名保持 1:1 对齐，避免内外两套叫法。
- 维护三类 Tailscale 模式边界：FlClash 0.9.6+ 原生开关走 `"none"`（不得添加 `route-exclude-address` / `DIRECT` 或注入 `type: tailscale` / `ts://`）；桌面端配合官方 Tailscale App（支撑 `proxynexus-serve`、`tailscale serve` 与 `t3 pair --tailscale`）走 `"direct"`；仅不支持原生开关的客户端（如 iPhone Mihomo 客户端）走 `"ts"`。
- 新增、重命名或删除 `proxynexus.js` 顶层可注入的 `const <KEY> = ...;` 常量或调整模式值时，保持单行声明格式，并同步检查更新 Mac Mini 本机 `~/Services/proxynexus-serve/server.js` 与 [`docs/proxynexus-serve.md`](docs/proxynexus-serve.md)。
- 新增或调整服务时，保持 `serviceDefinitions` 中的组名、测速地址、候选节点、静态兜底规则和 `ruleSets` 一致，并检查生成规则相对原配置的顺序。
- 节点筛选依赖 `config.proxies` 中的节点名称；不要把名称标签判断描述为真实出口地区、IP 协议或机场计费信息验证。脚本不展开 `proxy-providers`。
- 远程规则集使用 README 记载的上游来源。新增文件名或改变基础 URL 前，确认上游文件存在及影响范围；不要把上游分类称为服务厂商官方清单。
- APNs 的宽泛域名匹配可能改变非推送流量；涉及 APNs 规则时，说明匹配范围，并结合日志验证实际命中。
- 有歧义且不同理解会导致明显不同改动时，先说明并询问；文档、代码和运行结果冲突时，以可验证事实为准。

## 安全边界

- 不读取、打印、提交或上传订阅链接、节点凭据、token、`.env` 或其他私有配置。
- 不执行删除数据、重置仓库、覆盖用户配置等破坏性操作，除非用户明确要求。
- 不提交缓存、日志、构建产物或临时文件，除非用户明确要求。
- 不向外部服务发布或上传私有配置/项目文件；向 `origin/main` 推送项目改动前，需基于用户的明确指示或已确认的实施授权（见下方 Git 提交规范）。

## 验证与交付

- 修改 JavaScript 后运行 `node --check proxynexus.js` 检查语法。
- 若同步修改了 `~/Services/proxynexus-serve/server.js`，需执行 `node --check ~/Services/proxynexus-serve/server.js`，使用临时合成 `secrets.json` 验证各路由渲染与返回状态（严禁读取真实 `secrets.json`），并通过 `launchctl kickstart -k "gui/$(id -u)/com.proxynexus.serve"` 重启本地服务确认存活。
- 行为验证应使用不含真实凭据的合成配置检查生成的组、候选节点、规则顺序和 rule-provider；部署后还需在目标客户端检查 provider 状态、实际命中规则及连接出口。
- 不声称语法检查等同于客户端或网络行为验证；未执行的验证应明确说明。
- 交付前检查本次精确 diff 和 `git status`，列出改动文件及未验证边界。

## Git 提交规范

- 本项目由个人维护，日常开发只使用 `main` 分支；不设置 dev 分支，也不采用单独的 release 汇总提交流程。
- 提交标题使用 Conventional Commits：`<type>(可选 scope): <简短说明>`，首行控制在 50 到 72 个字符。常用 type：`feat`、`fix`、`docs`、`style`、`refactor`、`perf`、`test`、`build`、`ci`、`chore`、`revert`。
- `main` 上的提交直接记录具体实施，不使用 `release:` 标题。需要正文时，使用连续中文 `- ` 条目说明实现、影响范围和验证内容，条目之间不留空行。
- 彼此独立且适合单独回滚的变更拆分提交。只提交本次任务相关文件，不包含用户已有修改。
- 当用户明确下达实施指令或回复确认改动方案（如“没问题”“改吧”等），且本次任务修改的文件均已完成必要语法与合成配置验证、不包含敏感信息或未授权的已有修改/临时文件（如 `.DS_Store`）时，直接按规范提交并推送到 `origin/main`（若仅在探讨方案尚未确认改动、校验未通过或涉及其他仓库/分支，则先汇报不推送）。
