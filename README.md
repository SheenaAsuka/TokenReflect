<p align="center"><img src="icon.svg" width="80" height="80" alt="TokenReflect"></p>

# TokenReflect

**DeepSeek Harness 的本地用量与费用面板**

在 DSH 里查看今天哪个时段用量最高、各个模型用了多少 Token，以及按不同 API 费率估算的费用。支持在同一会话中切换来源。

**v0.1.0-beta.1 公开试用版**　适配 Windows 桌面版 DeepSeek Harness `0.3.0-rc.2`，主要界面为中文。其他 DSH 版本尚未验证，安装时会检查宿主版本。

[下载试用版](https://github.com/SheenaAsuka/TokenReflect/releases/tag/v0.1.0-beta.1) · [中文使用与开发指南](README-zh.md) · [上游项目](https://github.com/lurejewel/dsh-usage-plugin) · [MIT 许可证](LICENSE)

## 安装

1. 在 [GitHub Releases](https://github.com/SheenaAsuka/TokenReflect/releases/tag/v0.1.0-beta.1) 的 Assets 中下载 **`dsh-token-reflect-0.1.0-beta.1.zip`**，解压到一个新的固定目录。也可使用内容相同的 `.tgz`。
2. 打开「插件 → 添加插件」，填入解压得到的 **`package` 文件夹绝对路径**。该文件夹中应直接包含 `package.json`、`cordis.patch.yml`、`lib` 和 `locale`。
3. 确认包名 `dsh-token-reflect`、版本 `0.1.0-beta.1`。已有同名插件时请先停用旧版。启用后从侧栏打开「TokenReflect」，按桌面提示决定是否重启。

本试用版通过 GitHub 分发。请使用解压后的文件夹路径，不要只填写包名。安装不需要 npm、编译或配置 API 密钥。使用 GitHub 自动生成的 Source code 压缩包时，选择解压后含 `package.json` 的源码根目录。

### 从其他用量插件切换

TokenReflect 拥有独立的插件 ID、接口和设置。它可以直接统计已有的 DSH 本机日志，无需迁移会话。旧插件保存的分组、别名和费率不会自动导入。首次使用请打开「来源与费率」核对设置。

## 三个常用操作

| 想知道什么 | 在哪里查看 |
| --- | --- |
| 今天哪个小时用得最多 | 在「用量总览」选「今天」，点选 24 小时堆叠柱查看各来源的 Token 和调用次数。 |
| 哪个模型或来源产生了费用 | 选择日期范围与来源，切换「模型明细」和「来源明细」。 |
| 哪几天用量集中 | 在「消耗日历」切换 Token、参考费用、预计支出。点日期查看当天的模型明细。 |

## 配置个人或公用 API

先在 DSH 中使用相应来源，让本机日志里有可识别的用量记录，再打开「来源与费率」。

- 桌面登录账号和 DeepSeek 官方 API 默认归入个人组。已识别的 Flash、V4 Pro 模型按[官方峰谷价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)估算。
- 第三方网关默认显示为「其他 · 待定价」。如果单位提供免费服务，选择该来源并点「设为公用免费来源」，从首条可识别记录开始按零价计算。付费来源可以按模型和生效日期配置自己的费率。
- **参考总费用 = 个人账户费用 + 公用账户官方参考费用**。公用组的 DeepSeek 和 [MiniMax M4](https://platform.minimax.cn/docs/pricing/overview) 按已收录的中国区公开价格估算。其他组单列。
- **预计支出**根据所有选中来源各自的费率汇总。举例来说，个人费用 ¥5、免费网关的官方参考费用 ¥12，则参考总费用是 ¥17，预计支出是 ¥5。

两种金额均为本机日志估算。价格快照核对日期为 2026-12-15，用量日界和峰谷时段采用北京时间。人民币和美元分别汇总，实际扣款以平台账单为准。

## 本地数据与反馈

插件在本机读取 DSH 会话日志并提取用量，默认查看统计不会发起外部余额请求。点击「查询 DeepSeek 余额」会联系 DeepSeek，未登录时可能使用宿主配置的 `DEEPSEEK_API_KEY`。仅当该密钥确实用于官方服务时才使用这个功能。插件不向作者发送日志、密钥或遥测数据。

目前支持本机 JSONL 与 Zstandard 会话。来源按 Provider ID 区分，无法拆分共用同一标识的多把密钥。不同机器的历史不会自动合并。

欢迎在 [GitHub Issues](https://github.com/SheenaAsuka/TokenReflect/issues) 反馈。报告兼容性问题时，请提供 DSH 版本、插件版本、系统、复现步骤和经脱敏的报错。请勿附原始会话、密钥、内部网关地址或含账户信息的截图。

## About TokenReflect

This community beta targets **DeepSeek Harness Desktop 0.3.0-rc.2 on Windows**. Download the release ZIP, extract it, and select the absolute path of the `package` directory in the plugin manager. Open **TokenReflect** in the sidebar. Most dashboard labels are in Chinese. Usage is computed locally. Balance checks are opt-in.

Based on [lurejewel/dsh-usage-plugin](https://github.com/lurejewel/dsh-usage-plugin) under the [MIT license](LICENSE). TokenReflect is an independently maintained derivative with its own package identity and release cycle. The full source includes offline integration tests and packaging scripts for Node.js 24.
