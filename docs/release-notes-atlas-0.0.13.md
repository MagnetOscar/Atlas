## 流量统计与地球定位

- 流量和网速统一按十进制显示，卡片、列表、详情、图表和导出采用相同口径。原始字节数不变，200 GiB 的额度显示为 214.75 GB。
- GCP 可按账期读取公网出站快照，OCI 可读取官方出站用量快照。节点流量守护支持按配置显示出站或双向合计，保留「本周期已用」标签，并区分记录不完整和等待更新。
- 地球支持按城市显示同一国家的多个节点，并恢复汇聚到监控站点的连线。隐藏节点 IP 时也可使用已配置的位置。

外部用量需另行配置数据源，刷新时间取决于采集器及供应商。仅安装主题不会启用云端查询或回程探测。已有回程组件无需升级。

[节点流量守护](https://github.com/MagnetOscar/Atlas/blob/atlas-v0.0.13/docs/node-traffic-guard.md) · [地球定位](https://github.com/MagnetOscar/Atlas/blob/atlas-v0.0.13/docs/globe-locations.md) · [完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.12...atlas-v0.0.13)
