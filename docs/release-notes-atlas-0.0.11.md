# Atlas v0.0.11

合入[PR32](https://github.com/MagnetOscar/Atlas/pull/32)，回应[PR31](https://github.com/MagnetOscar/Atlas/pull/31)的两项问题。

- 三网IPv4、IPv6和未知地址族分别计算延迟、丢包及历史。首页优先显示IPv4，只有IPv6时保留IPv6；原有标题提示显示独立数值。保留全部原始任务、真实100%失败、旧任务及显式选定的独立中转段。
- 集中管理取消后端版本白名单，改用原生RPC能力、响应结构、插件health/snapshot协议和存储校验。未知新版本在实际兼容时可用，缺少能力或协议不兼容时拒绝对应操作，不承诺任意后端兼容。
- 保留原布局、样式、管理员鉴权、确认、配置冲突检测、回读及失败补偿；账单、周期统计、设置、插件和采集计划不变。

## 安装与验证

仅下载本页的主题ZIP，通过Komari后台主题管理上传。包内仅有komari-theme.json、preview.png和dist/；SHA256见本页下方。GitHub自动Source code不是安装包。

已通过完整Linux CI、本机Windows可运行回归、原生Komari 1.6.1隔离安装及管理读写／升级回退验证。未来版本通过能力协商并不等于全部版本已逐一实装验证。公开任务无地址元数据且名称未标注地址族时，保留unknown，不通过管理员接口或DNS猜测。

兼容边界：主题在Komari 1.6.2的原生安装及配置保留检查通过，但现有可选回程插件0.4.0自身仍声明仅支持1.6.1，安装到1.6.2会被后端拒绝。本版不修改插件，使用该插件的用户请保留1.6.1；取消主题白名单不等于取消插件自身要求。

完整周期统计仍要求后端保留足够历史；主题不会恢复已丢失记录或改变后端保留策略。回滚可重新上传0.0.10主题，保留原配置。

[完整差异](https://github.com/MagnetOscar/Atlas/compare/atlas-v0.0.10...atlas-v0.0.11) · [验收记录](https://github.com/MagnetOscar/Atlas/blob/atlas-v0.0.11/docs/verification/review-0.0.11.json) · [可选组件单独下载](https://github.com/MagnetOscar/Atlas/releases/tag/atlas-components)
