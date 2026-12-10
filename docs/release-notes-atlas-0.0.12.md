# Atlas v0.0.12

合入[PR34](https://github.com/MagnetOscar/Atlas/pull/34)，修复后端及回程组件升级兼容限制。

- 回程插件、主题管理和可选Full工具按真实能力／协议判断兼容，不按后端版本名称拒绝工作；管理员／Agent鉴权及权限保持。
- TcpQuality准备阶段动态解析官方latest稳定版、对应源码及架构资产digest。安全解包、验证实际命令／输出合同后原子切换，失败保留原运行环境；不再内置旧rootfs哈希或单一上游commit白名单。
- 旧采集数据继续可读，主题和插件不混算协议或伪造未知结果。现有布局、账单、流量重置、节点配置与每日采集计划不变。
- 针对[移动端报告#35](https://github.com/MagnetOscar/Atlas/issues/35)，仅为三网延迟／丢包面板的内部容器明确设置100%宽度，避免按内容收缩；不改变面板尺寸或数据。

## 安装与组件

主题管理只上传本页唯一的主题ZIP；顶层仅komari-theme.json、preview.png和dist/，SHA256见下方。插件／TQ不能上传到主题管理。

- [回程插件0.4.1](https://github.com/MagnetOscar/Atlas/releases/download/atlas-components/atlas-route-plugin-0.4.1.zip)：在原生插件管理上传，保留既有审批与策略。使用旧0.4.0插件的用户应先升级插件，再升级Komari后端。
- [TQ附件0.4.1](https://github.com/MagnetOscar/Atlas/releases/download/atlas-components/atlas-komari-tcpquality-0.4.1.zip)：放在本机Komari Agent附件路径，按[说明](https://github.com/MagnetOscar/Atlas/blob/atlas-v0.0.12/companion/tcpquality/README.md)准备或以--update更新到届时官方最新稳定运行环境。不会创建独立服务或改cron；现有机器应沿用自己的目录、身份及调度。

## 验证范围

复用PR34精确运行时已通过的454项Linux单元／组件、108项附件测试及278项桌面／手机浏览器测试。官方Komari1.6.1和当前latest1.6.2已完成原生插件、权限、结果、持久化及管理保存／升级回退验证；TQ当前latest v1.00059已完成Linux amd64真实下载、动态校验、安全准备和隔离CLI启动。

UI宽度修复另通过60项Chromium／WebKit相关文件和85项UI契约预检；完整Linux与发版检查按最终源码执行。现代引擎默认布局未原生复现报告者手机，收缩约束回归可复现并验证修复，真实手机Safari反馈仍需独立确认。未把隔离准备／合成结果验证称为公网三网测量或ARM64原生执行验收；未来若API／命令／CSV发生破坏性变化，仍需协议适配。发版及CA实装结果另行记录。

[完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.11...atlas-v0.0.12) · [验收记录](https://github.com/MagnetOscar/Atlas/blob/atlas-v0.0.12/docs/verification/review-0.0.12.json) · [独立组件与校验](https://github.com/MagnetOscar/Atlas/blob/atlas-v0.0.12/docs/components.md)
