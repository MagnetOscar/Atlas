# Atlas 更新记录

日期为北京时间。仅记录已发布的 Atlas 软件版本；未合并 PR 不算发布内容。上游历史见[归档](docs/archive/upstream-changelog.md)。

## 0.0.13 — 2026-12-30

- #37 将流量、网速、图表和导出统一为十进制单位。原始字节数、内存和磁盘显示不变。
- #38、#39 支持读取 GCP 当前账期公网出站用量，沿用「本周期已用」标签。
- #40 恢复地球上的城市级节点标记和指向监控站点的连线，支持隐藏节点 IP 的访客视图。
- #42 支持按节点计量方向和账期读取流量守护快照，区分不完整记录与待更新数据。
- #43 支持读取 OCI 官方出站用量快照，保留额度精度。例如 200 GiB 显示为 214.75 GB。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.13) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.12...atlas-v0.0.13)

## 0.0.12 — 2026-12-10

- 合入PR34：原生插件与Full安装工具取消后端版本白名单，按真实能力、响应结构及协议校验；保留鉴权、配置冲突检查、回读和补偿。
- TcpQuality按官方latest动态解析当前稳定版、源码及对应资产校验值，安全准备后原子切换运行环境；不再因旧版本、固定rootfs哈希或单一上游commit拒绝兼容的新发行。
- 主题与插件按数据协议接收新旧采集器结果；保留原布局、账单、重置时间、节点策略和采集调度。主题ZIP与0.4.1插件／TQ附件分别提供。
- 针对issue35，为三网面板直接子容器显式补齐宽度，避免按钮内容收缩导致历史条只占半宽；增加Chromium／WebKit回归，其他布局保持。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.12) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.11...atlas-v0.0.12)

## 0.0.11 — 2026-12-09

- 合入PR32，回应PR31：三网IPv4、IPv6及未知地址族分别计算延迟、丢包与历史；保留真实失败、旧任务及原中转链路语义，现有标题提示可查看各组结果。
- 移除集中管理的后端版本白名单，改用原生RPC能力与插件协议／存储校验；管理员鉴权、冲突检查、回读和补偿保持。
- 页面布局、样式、账单、流量周期、组件及采集计划不变；只提供主题ZIP，SHA256写进发行说明。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.11) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.10...atlas-v0.0.11)

## 0.0.10 — 2026-11-20

- 正式收录 PR #28：修复流量查询空聚合层，显示可信的已记录小计，缺失历史不冒充完整周期配额。
- 保留原 UI、逐节点时区／重置时间及计费方向；闭合历史缓存，近期分钟数据继续刷新。
- 说明后端四项流量指标须保留至少 36 天；主题 ZIP 不会自动修改后端配置，也不能恢复已删除历史。
- 本次复用已通过的 PR28 验收，仅更新版本和发行材料；不重复部署、测试或备份。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.10) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.9...atlas-v0.0.10)

## 0.0.9 — 2026-11-19

- 合入 PR #26：三网回程展开详情后保持三条运营商行间距，避免摘要区域收缩。
- 保留 0.0.8 的免费节点“长期／免费”显示，以及付费账单、独立重置时间和其他功能。
- 仅提供主题 ZIP，SHA256 写入 Release 说明；回程组件与采集时间不变。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.9) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.8...atlas-v0.0.9)

## 0.0.8 — 2026-11-19

- 合入 PR #27：首页网络概览的到期／费用格统一显示账单信息；零价及既有免费标记节点显示“长期／免费”。
- 付费节点的到期、剩余价值和金额隐藏行为不变；CPU 下方保留原有负载，其他布局不变。
- 主题仍单独提供一个 ZIP，SHA256 写入 Release 说明；回程组件及采集计划不变。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.8) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.7...atlas-v0.0.8)

## 0.0.7 — 2026-11-19

- 合入 PR #23，写实地球恢复原始基线的长线段接续脉冲节奏；常驻实线模式不变。
- 保留 0.0.6 的跨洋连线高度、国旗避让与点阵地球裁切修复。
- 按新流程仅提供原生主题 ZIP，SHA256 写入 Release 说明；插件／TcpQuality 继续单独下载。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.7) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.6...atlas-v0.0.7)

## 0.0.6 — 2026-11-19

- 合入 PR #22：修复真实地球长距离连线被球面遮挡，保留国旗淡出期间的连线避让。
- 降低点阵地球连线高度，修复顶部裁切。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.6) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.5...atlas-v0.0.6)

## 0.0.5 — 2026-11-18

- 合入 PR #20：响应式卡片、宽容器与单行头部标签。
- 首页网络概览／回程双栏，统一线路和等级胶囊；地球／地图连线避让国旗。
- PR #21 仅补版本、说明和验收材料，没有额外 UI 修改。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.5) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.4...atlas-v0.0.5)

## 0.0.4 — 2026-11-18

- 升级为独立 Komari TcpQuality 附件，保留 IPv4、IPv6、UDP 两地址族和 IPv4 大包的省份分组结果。
- 三行回程面板显示运营商、线路、等级／状态与时间，不强制标注特定商业线路。
- 既有调度和原生鉴权控制每小时采集，无新增常驻服务；缺失 IPv6 如实标记不可用。
- 主题与插件／附件分开交付，保留 TcpQuality 上游 GPL 源码和许可。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.4) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.3...atlas-v0.0.4)

## 0.0.3 — 2026-11-18

- 首页新增 TCP／UDP 连接块，旁侧双格显示三网回程。
- 接入独立插件与节点 Helper，按原生节点身份采集和保存结果。
- 支持运营商排序、展开详情、未测／过期状态及显式开启的公开摘要。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.3) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.2...atlas-v0.0.3)

## 0.0.2 — 2026-11-17

- 修复费用弹窗边框、留白、按钮居中与原图标。
- 三网排序持久化，支持拖动、触屏按钮和键盘操作。
- 增加方块／波浪线切换与 TCP、UDP 数量独立开关。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.2) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.1...atlas-v0.0.2)

## 0.0.1 — 2026-11-17

- 统一 Atlas 品牌、主题身份与旧配置条件迁移，保留原版权。
- 完善逐节点时区、日期和时分的独立流量周期，处理夏令时、短月份与旧配置。
- 节点金额保持原币种，顶栏按在线汇率汇总为选定币种。
- 建立受保护 PR、CI、原生 ZIP 与独立标签发布流程。

[Release](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-v0.0.1) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/baseline/v1.2.1...atlas-v0.0.1)

各版保留未变更的设置和数据语义；组件兼容性、安装限制和 SHA256 见对应 Release 与[下载索引](docs/downloads.md)。
