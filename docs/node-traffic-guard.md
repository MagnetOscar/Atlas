# 节点流量守护接入

在现有逐节点 `trafficCycleConfig` 里加入 `quotaSource: "node-traffic-guard"`。这适用于已有守护按商家重置时刻累计双向字节的节点。由服务端同源发布 `/assets/atlas-quota-<节点 UUID>.json`，正文包含 `schema: 1`、`source: "node-traffic-guard"`、`node`、`start`、`end`、`measured`、`up`、`down` 与 `complete`。时间字段为 Unix 毫秒，流量字段为非负整数字节。

`start` 和 `end` 必须精确对应当前节点的计费周期。Atlas 拒收过期、错节点或跨周期数据。`complete: false` 时仍显示已记录用量，但余额未知。真值只说明守护覆盖了本期。商家在计费边缘统计的流量可能与节点网卡计数有差异。
