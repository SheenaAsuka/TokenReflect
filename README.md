<p align="center"><img src="icon.svg" width="68" height="68" alt=""></p>

<h1 align="center">TokenReflect</h1>

<p align="center"><strong>简体中文</strong> · <a href="README.en.md">English</a></p>

<p align="center">在 DeepSeek Harness 里分开看个人和公用 API 的 Token 用量与费用。</p>

<p align="center"><a href="https://github.com/SheenaAsuka/TokenReflect/releases/download/v0.1.0-beta.2/dsh-token-reflect-0.1.0-beta.2.zip"><strong>下载 beta.2 安装包</strong></a> · <a href="https://github.com/SheenaAsuka/TokenReflect/archive/refs/heads/main.zip"><strong>下载开发版 ZIP（main）</strong></a> · <a href="https://github.com/SheenaAsuka/TokenReflect/releases/tag/v0.1.0-beta.2">发布说明</a> · <a href="README-zh.md">使用与开发指南</a> · <a href="https://github.com/SheenaAsuka/TokenReflect/issues">反馈问题</a></p>

**使用 DSH 0.3.0-rc.4 或 0.4.x？** 请[下载开发版 ZIP](https://github.com/SheenaAsuka/TokenReflect/archive/refs/heads/main.zip)，解压后在「插件 → 添加插件」中选择 `TokenReflect-main` 目录。已发布的 beta.2 仅支持 0.3.0-rc.2 和 0.3.0-rc.3。

开发版的 DSH 版本范围为 `>=0.3.0-rc.2 <0.5.0-0`。已在 Windows 上验证 DSH 0.3.0-rc.2、rc.3、rc.4 和 0.4.0-rc.1。后续 0.3.x 和 0.4.x 版本可通过版本检查，实际功能取决于宿主接口。0.5.0 起（含预览版）需重新验证。

## 今天哪个小时用得最多？

在「用量总览」选「今天」，蓝色代表个人账户，绿色代表示例中的公用 API。点任意一根柱子，就能看到这一小时的总调用次数和各来源的用量。即使在同一会话里切换 API，只要日志记录了不同的提供商标识，TokenReflect 就能分别统计。

![今日用量按来源堆叠，15 点到 16 点达到高峰，个人和公用 API 合计使用 251,280 Token](docs/screenshots/today.png)

**图里的公用 API 免费，为什么还有 ¥1.00？** 这是按模型官方价估算的参考费用。个人账户预计花费 ¥3.08，公用 API 预计花费 ¥0，所以当天的**预计支出为 ¥3.08**，**参考总费用为 ¥4.08**。

> 所有截图均来自隔离运行的插件，使用虚构来源和合成记录。截图中的用量、费用和自定义单价仅用于演示。

## 安装

| 下载 | 解压后在 DSH 中选择 | 适用场景 |
| --- | --- | --- |
| [已发布版 beta.2](https://github.com/SheenaAsuka/TokenReflect/releases/download/v0.1.0-beta.2/dsh-token-reflect-0.1.0-beta.2.zip) | `package` | 适用于 Windows 桌面版 DSH rc.2 和 rc.3。[发布页](https://github.com/SheenaAsuka/TokenReflect/releases/tag/v0.1.0-beta.2)提供 TGZ 和 SHA-256 校验文件。 |
| [开发版 main](https://github.com/SheenaAsuka/TokenReflect/archive/refs/heads/main.zip) | `TokenReflect-main` | 已在 Windows 桌面版 DSH 0.3.0-rc.2、rc.3、rc.4 和 0.4.0-rc.1 验证。支持用量自动刷新、模型识别和官方参考价同步。 |

1. 解压到一个可以长期保留的新目录。打开 DSH 的「插件 → 添加插件」，粘贴上表所列文件夹的完整路径。该目录下应直接包含 `package.json`、`cordis.patch.yml`、`lib` 和 `locale`。两版都无需编译或填写 API 密钥。
2. 核对包名 `dsh-token-reflect`。两版共用插件 ID 和本地费率设置，切换时先停用旧版，避免同时启用。按提示重启 DSH，从侧栏打开 **TokenReflect**。
3. 开发版 ZIP 下载的是当时的 `main` 源码。新提交合并后，已安装的副本不会自动更新。要跟进更新，请重新下载并解压到新目录，再切换安装路径。

如果之前下载过开发版，请重新下载。仅更新 DSH 不会更改本地副本的版本声明。插件可直接统计本机历史。使用其他插件设置的别名、分组和费率需要重新配置。

## 从一周趋势查到某一天

选「7 天 → 模型明细」，可以按模型和来源对比输入、缓存、输出和费用。下图中，公用 API 占这 7 天用量的 **56.4%**，预计支出为 **¥0.00**。点击某天的柱子，可直接打开那一天的日历明细。

![近 7 天的每日用量与模型明细，公用 API 处理了 389 万 Token，个人账户处理了 302 万 Token](docs/screenshots/week.png)

「消耗日历」可以在 **Token 用量、参考费用、预计支出** 之间切换。颜色越深，所选指标越高。点 11 月 27 日能查看当天 69 次调用的模型明细，再点一次回到整月。

![11 月消耗日历选中 27 日，下面显示个人账户和公用 API 的调用次数、缓存读取量和两种费用](docs/screenshots/calendar.png)

## 开发版新增功能

### 用量自动刷新

插件启动时在后台建立本机用量索引，首次读取较长的历史需要几秒。索引就绪后，打开面板直接读取内存中的统计。DSH 写入新的用量记录后，插件只读取追加的日志批次。面板可见时，每 0.5 秒向本机检查一次统计是否变化，自动更新 Token 和费用。没有用量数据的流式文本不会计费。切到后台或关闭面板会暂停界面轮询。

余额、用量和官方价目分别刷新。自动检查用量不会触发余额查询。用量索引只留在当前 DSH 进程内存中，插件卸载后清除。

### 自动识别模型与同步参考价

打开「来源与费率」并选择来源。「已识别模型」同时列出 DSH 已接入的模型和历史用过的模型。打开此页时立即读取本机目录，页面可见时每 30 秒重查。没有用量的模型也能提前设置费率。部分适配器无法列出模型时，首条用量写入后会自动显示。

「自动同步官方价」默认关闭，按需开启。启用后，面板可见时每 12 小时核对一次 [Kimi](https://platform.kimi.com/docs/pricing/chat)、[DeepSeek](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) 和 [MiniMax](https://platform.minimax.cn/docs/pricing/overview) 的中国区公开价目。发现支持范围内尚未定价的接入模型时也会尝试提前检查。也可点「同步官方价」。请求只发往固定页面，不附带模型清单、密钥、用量或网关地址。价格变化从检测当天（北京时间）起生效。同步失败时保留已知价格，未匹配的型号显示「未匹配官方价」。

Kimi K3.1 Pro HighSpeed 每百万 Token 的内置参考价为未命中输入 ¥26、缓存读取 ¥1.30、缓存写入 ¥26、输出 ¥136。DSH 未记录缓存时长，按默认 5 分钟估算，1 小时缓存写入的费用可能偏低。自动同步保留免费和自定义支出规则。实际按官方价结算的来源可选「跟随官方参考价」。

## 给不同 API 设置费率

桌面登录账号和 DeepSeek 官方 API 默认归入「个人」。新发现的第三方来源默认归入「其他」，显示「待定价」。

- **免费网关**　选中尚未配置费率的来源，点「设为公用免费来源」。从首条可识别记录起，该来源的所有模型按零价估算支出，仍保留用量和可计算的官方参考费用。
- **付费网关**　保存名称与分组，选择模型、生效日期和「自定义固定费率」，按每百万 Token 填写四项单价，再点「保存费率」。模型专属规则优先于来源默认规则。

下图演示如何让公用 API 从 12 月 1 日起仅对 Flash 采用新费率。保存后，11 月的记录仍按原来的免费规则计算。

![虚构来源 demo-shared 的费率编辑器，为 Flash 设置生效日期、币种、未命中输入、缓存读取、缓存写入和输出单价](docs/screenshots/pricing.png)

| 金额 | 计算方式 |
| --- | --- |
| 预计支出 | 按各来源和模型的设定费率合计，包含「其他」组中已定价的调用。 |
| 参考总费用 | 个人账户费用加上公用账户按模型官方价估算的费用。「其他」组单列。 |

内置价目快照核对于 2026-12-17，涵盖部分 Kimi、[DeepSeek 模型](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)和 [MiniMax M4 系列](https://platform.minimax.cn/docs/pricing/overview)。日界和峰谷时段按北京时间计算，人民币和美元分开汇总。待定价的调用仍计入用量，金额只含已定价部分。实际扣款以服务商账单为准。

## 数据与隐私

- 插件在本机读取 DSH 的 JSONL 和 Zstandard 会话日志，不向项目作者发送日志、密钥或遥测数据。不同设备的历史不会自动合并。共用同一个提供商标识的多把密钥无法区分。
- 默认只统计本机用量。点击「查询 DeepSeek 余额」后，插件会联系 DeepSeek，本次打开期间手动刷新也会查询余额。未登录时可能使用宿主的 `DEEPSEEK_API_KEY`。如果这个变量存放第三方凭据，请勿使用余额查询。
- [反馈问题](https://github.com/SheenaAsuka/TokenReflect/issues)时，请附系统、DSH 和插件版本、复现步骤与脱敏报错。分享截图前请遮住账户、余额、来源标识、密钥和网关地址，避免上传原始会话。

## 开发与致谢

[使用与开发指南](README-zh.md)包含计费细节、统计范围、Node.js 24 离线测试和打包步骤。TokenReflect 基于 [lurejewel/dsh-usage-plugin](https://github.com/lurejewel/dsh-usage-plugin) 开发，由社区独立维护，保留原始 [MIT 许可证](LICENSE)。

[English](README.en.md) · [返回顶部](#tokenreflect)
