# GCP Standard 公网出站配额

把节点周期的 `quotaSource` 设为 `gcp-standard-egress`。该节点的配额读数使用同源 `/assets/atlas-egress-<uuid>.json`，由部署方使用已有的月度 GCP 公网出站采集提供。配置的周期需与采集周期相同。CA 的两台 GCP 使用 America/Los_Angeles 每月 1 日 00:00。

JSON 包含 `schema: 1`、`node`（同一 UUID）、`bytes`（本周期累计出站字节数）、`start`、`end` 和 `measured`（三项均为 Unix 毫秒）。采样时间应来自监控数据。周期或身份不符、超过十分钟或读取失败时，配额显示待更新。只提供与面板可见性相同的摘要，凭据和原始云报告留在采集端。

Google 的 `networking.googleapis.com/vm_flow/egress_bytes_count` 按 `remote_location_type=EXTERNAL` 过滤，用于跟踪 Standard Tier 公网出站。Google Cloud Billing 按 SKU 结算，可能有回填或当前还未入账的记录。网卡速度、累计流量和历史曲线仍展示主机采样。[Google Cloud 指标](https://docs.cloud.google.com/monitoring/api/metrics_gcp_i_o#networking)。
