# TokenReflect 安装与二次开发指南

[中文首页](README.md) · [English](README.en.md)

## 在桌面版加载

**使用 DSH 0.3.0-rc.4 或 0.4.x？** 请[下载开发版 ZIP](https://github.com/SheenaAsuka/TokenReflect/archive/refs/heads/main.zip)，解压后在「插件 → 添加插件」中选择 `TokenReflect-main` 目录。已发布的 beta.2 仅支持 0.3.0-rc.2 和 0.3.0-rc.3。

开发版的 DSH 版本范围为 `>=0.3.0-rc.2 <0.5.0-0`。已在 Windows 上验证 DSH 0.3.0-rc.2、rc.3、rc.4 和 0.4.0-rc.1。后续 0.3.x 和 0.4.x 版本可通过版本检查，实际功能取决于宿主接口。0.5.0 起（含预览版）需重新验证。

| 下载 | 解压后在 DSH 中选择 | 适用场景 |
| --- | --- | --- |
| [已发布版 beta.2](https://github.com/SheenaAsuka/TokenReflect/releases/download/v0.1.0-beta.2/dsh-token-reflect-0.1.0-beta.2.zip) | `package` | 适用于 Windows 桌面版 DSH rc.2 和 rc.3。[发布页](https://github.com/SheenaAsuka/TokenReflect/releases/tag/v0.1.0-beta.2)提供 TGZ 和 SHA-256 校验文件。 |
| [开发版 main](https://github.com/SheenaAsuka/TokenReflect/archive/refs/heads/main.zip) | `TokenReflect-main` | 已在 Windows 桌面版 DSH 0.3.0-rc.2、rc.3、rc.4 和 0.4.0-rc.1 验证。支持用量自动刷新、模型识别和官方参考价同步。 |

1. 解压到一个可以长期保留的新目录。打开 DSH 的「插件 → 添加插件」，粘贴上表所列文件夹的完整路径。该目录下应直接包含 `package.json`、`cordis.patch.yml`、`lib` 和 `locale`。两版都无需编译或填写 API 密钥。
2. 核对包名 `dsh-token-reflect`。两版共用插件 ID 和本地费率设置，切换时先停用旧版，避免同时启用。按提示重启 DSH，从侧栏打开 **TokenReflect**。
3. 开发版 ZIP 下载的是当时的 `main` 源码。新提交合并后，已安装的副本不会自动更新。要跟进更新，请重新下载并解压到新目录，再切换安装路径。

当前开发版的清单标识为 `0.1.0-beta.2.dev.1`，供 DSH 区分开发版和已发布的 `0.1.0-beta.2`。下文以开发版为准。用 PowerShell 的 `Get-FileHash -Algorithm SHA256` 校验 beta.2 安装包时，请对照发布页的 `SHA256SUMS-0.1.0-beta.2.txt`。该校验文件不适用于随主分支变化的开发版 ZIP。

中文和英文显示名均为「TokenReflect」。本项目使用独立的包名、接口、样式和设置键。旧插件的本机日志可直接统计，别名、来源分组和自定义价格需要重新设置。

## 看懂三页统计

| 页面 | 可以做什么 |
| --- | --- |
| 用量总览 | 默认最近 7 天。可选今天、30 天、本月、全部或自定义日期。按来源、分组或模型筛选，再切换来源明细和模型明细。柱状图按来源堆叠，点击单日进入日历，点击多日区间可缩小范围。 |
| 消耗日历 | 按北京时间逐月查看 Token、参考费用或预计支出热力图，按人民币和美元分开显示。点击日期查看当天各来源、各模型的明细，再点一次回到整月。来源和模型筛选继续生效，月份单独选择。 |
| 来源与费率 | 选择提供商，保存显示名称与分组。可按来源或具体模型保存带生效日期的费率。分组决定参考费用的口径，预计支出按具体来源和模型费率计算。 |

### 今天的小时图

点击「用量总览 → 今天」，每根柱子对应北京时间的一小时。00 表示 00:00 至 01:00，01:00 整归入下一根柱子，23 表示 23:00 至次日 00:00。时间取每条用量记录的结算时间。一天有 24 个时段，尚未到来的时段置灰，已到时段的空柱表示没有用量。当前小时只显示截至最近一次查询的计数。

柱子按来源堆叠，沿用来源、分组和模型筛选。图下默认显示最高用量时段。点击某一根柱子查看该小时的 Token、调用次数和来源拆分，再点一次回到最高时段。选中柱子不会改变整日费用总计。展开「查看今日合计柱状图」可查看全天合计。跨过午夜或数据没有同步时，请点击「刷新」。

**日历图例**　颜色越深，所选指标数值越大。每月按当前筛选结果的正值第 95 百分位调整色阶，跨月比较请看数值。空白表示无记录。免费调用保留 Token，预计支出为零，参考费用仍可有金额。横线表示无所选币种的金额。「待定价」表示缺少可用单价或计价明细，星号表示当日仅部分记录可计费。

**验证公用账户**　在「来源与费率」中选择一个确实免费的第三方网关，点击「设为公用免费来源」。此快捷操作适用于尚未设置费率的第三方来源，从首次记录日期起将其所有模型设为零价。已有规则时，请分别调整分组和费率。然后在有用量的月份，选择该来源，轮流查看「参考费用 · ¥」和「预计支出 · ¥」。已识别的模型会显示官方参考金额，免费调用的预计支出为 ¥0.00。

## 计费方式

### 参考总费用和预计支出

| 口径 | 个人分组 | 公用分组 | 其他或未知来源 |
| --- | --- | --- | --- |
| 参考总费用 | 按个人设定费率 | 按模型官方价 | 单独列出，合计不含这一组 |
| 预计支出 | 按个人设定费率 | 按公用设定费率 | 按各自设定费率 |

**参考总费用 = 个人账户费用 + 公用账户官方参考费用**。假设个人费用是 ¥5.02，免费公用账户使用 MiniMax M4 的官方参考费用是 ¥25.30。两者的参考总费用为 ¥30.32，预计支出为 ¥5.02。若把公用账户的设定费用调整到 ¥7.00，预计支出就变为 ¥12.02，参考总费用仍是 ¥30.32。

- `deepseek-account` 默认归入个人分组，个人费用默认按 DeepSeek 峰谷价估算。设置个人自定义价格后，个人在两种口径下的金额同步调整。
- 新的第三方来源默认属于「其他」，支出显示待定价。将其归入「公用」后，官方参考费用按已收录的模型单价计算。免费或自定义价格单独决定预计支出。
- `deepseek-official` 默认归入个人组，已识别的 DeepSeek 模型按内置价估算支出。分组变更对本地历史显示生效，不改变原始日志及来源的支出费率。
- 来源缺失且无法推断的记录归入「未知来源」。相同 Provider ID 下的不同密钥或登录身份无法仅靠这些日志区分。
- 所有金额跟随来源、模型和日期筛选。只选一种分组时显示该组的金额。参考费用和预计支出分别累计缺失价格的调用，待定价部分不计入已知金额。合计按未舍入值计算，各分项显示值相加偶尔会和合计相差一分。人民币和美元分别汇总。

### 识别模型与同步单价

插件启动时在后台建立本机用量索引，首次读取较长的历史需要几秒。索引就绪后，打开面板直接读取内存中的统计。DSH 写入新的用量记录后，插件只读取追加的日志批次。面板可见时，每 0.5 秒向本机检查一次统计是否变化，自动更新 Token 和费用。没有用量数据的流式文本不会计费。切到后台或关闭面板会暂停界面轮询。

余额、用量和官方价目分别刷新。自动检查用量不会触发余额查询。用量索引只留在当前 DSH 进程内存中，插件卸载后清除。

打开「来源与费率」并选择来源。「已识别模型」同时列出 DSH 已接入的模型和历史用过的模型。打开此页时立即读取本机目录，页面可见时每 30 秒重查。没有用量的模型也能提前设置费率。部分适配器无法列出模型时，首条用量写入后会自动显示。

「自动同步官方价」默认关闭，按需开启。启用后，面板可见时每 12 小时核对一次 [Kimi](https://platform.kimi.com/docs/pricing/chat)、[DeepSeek](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) 和 [MiniMax](https://platform.minimax.cn/docs/pricing/overview) 的中国区公开价目。发现支持范围内尚未定价的接入模型时也会尝试提前检查。也可点「同步官方价」。请求只发往固定页面，不附带模型清单、密钥、用量或网关地址。价格变化从检测当天（北京时间）起生效。同步失败时保留已知价格，未匹配的型号显示「未匹配官方价」。

Kimi K3.1 Pro HighSpeed 每百万 Token 的内置参考价为未命中输入 ¥26、缓存读取 ¥1.30、缓存写入 ¥26、输出 ¥136。DSH 未记录缓存时长，按默认 5 分钟估算，1 小时缓存写入的费用可能偏低。自动同步保留免费和自定义支出规则。实际按官方价结算的来源可选「跟随官方参考价」。

### 内置人民币参考价

单位为每百万 Token 的人民币金额。MiniMax 采用 [中国区官方标准价](https://platform.minimax.cn/docs/pricing/overview)，对本机记录的 M4 按该价目快照回算。价格于 2026-12-17 对照 [DeepSeek 模型与价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)及[更新日志](https://api-docs.deepseek.com/zh-cn/updates/)核对。DeepSeek 的内置分时价从 2026-10-17 起用于估算。更早的记录可手动补充支出费率，公用 DeepSeek 官方参考费用标为待定价。下表列出部分内置价，最新数据见「来源与费率」。

| 模型 | 时段 | 缓存未命中 | 缓存读取 | 缓存写入估价 | 输出 |
| --- | --- | ---: | ---: | ---: | ---: |
| Flash | 空闲 | 1 | 0.02 | 1 | 4 |
| Flash | 高峰 | 2 | 0.04 | 2 | 8 |
| V4 Pro | 空闲 | 4.5 | 0.15 | 4.5 | 13.5 |
| V4 Pro | 高峰 | 9 | 0.30 | 9 | 27 |
| MiniMax M4 | 全天 | 5 | 0.30 | 未单列 | 20 |
| MiniMax M4 Highspeed | 全天 | 10 | 0.60 | 未单列 | 40 |

Flash 匹配 `deepseek-flash`、`deepseek-v4-flash`、`deepseek-v4-flash-vision-exp` 及 V4.1 Flash 的 1017、1214 版本名。Pro 匹配 `deepseek-v4-pro` 和 `deepseek-v4-pro-0813`。匹配忽略大小写。DeepSeek 缓存写入按未命中输入价估算。

公用分组的 MiniMax 公开价匹配 `MiniMax-M4` 和 `MiniMax-M4-Highspeed`。官方未单列缓存写入费率。如日志报告了独立的缓存写入量，该次调用的参考费用标为待定价，同日其他可计价调用照常统计。

DeepSeek 按日志用量结算时间判断时段。北京时间周一到周五 09:00 至 12:00、14:00 至 18:00 为高峰，起点包含、终点不含。周末和节假日按空闲价处理。节假日表依据 [2026 年放假安排](https://zwfw.gansu.gov.cn/huixian/zczx/tzgg/art/2025/art_715c16a75e4d4c289c295e77772c7274.html)和 [2027 年放假安排](https://gaj.wuhan.gov.cn/jmzx/gwyxx/202611/t20261106_2875651.html)。后续年份需更新表格，未维护的年份仅按星期和时段计算。跨时段请求可能与实际扣款不同。

### 添加或恢复费率

1. 在「来源与费率」选择目标提供商，指定「来源下的全部模型」或一个已接入或有记录的模型。
2. 选择生效日期，再选「使用内置规则」「跟随官方参考价」「免费 · 零价」或「自定义固定费率」。自定义价格按每百万 Token 填写未命中、缓存读取、缓存写入和输出四项，支持人民币、美元及最多 6 位小数。固定费率全天相同。
3. 点击「保存费率」。同一来源、模型和日期已有规则时，按钮会显示「更新同日费率」。点下方已有规则可调出明细。需要恢复内置价格时，在相同范围选「使用内置规则」并保存。

具体模型规则优先于来源通用规则，每个范围取调用当日已生效的最近一条。具体模型选「使用内置规则」时会直接使用插件的内置规则。更改过去的生效日期会重算对应日期起的估算值。价格按分项乘以 Token 后相加，按币种分开累计，最后显示时再舍入。设置保存在当前客户端的 `localStorage` 中，键为 `dsh-token-reflect:pricing:v1`。清除该客户端的本地存储会丢失自定义设置，不同客户端不会自动同步。

## 统计范围与隐私

- 使用 `DSH_HOME/sessions`，默认 `~/.dsh/sessions`。读取可识别的本机 JSONL 和 Zstandard 会话。自定义 SQLite 存储、其他设备、被移除或无法读取的日志不在覆盖范围内。损坏记录可能导致少计。独立搜索、抓取、OCR、语音等其他计费项不计入金额。
- 同一目录优先最高正式日志版本，同版本优先压缩文件。读取用量结算事件与旧版分块。同一轮、同一步保留最终有效样本，出现重试信号时单独结算前次尝试。正用量样本数显示为有效调用次数。
- 按响应的 `data.message.source.provider` 与 `model` 拆分，会话中途换来源可分别计量。来源缺失时回退到当前请求上下文，仍无来源则标记为未知。总览中的「统计口径与去重」展示回退次数及全历史排除数。
- 有消息 ID、来源和模型时，对 ID、时间、来源、模型、用量及推理计数做组合摘要，识别分支会话复制的相同记录。摘要仅用于本次内存扫描。没有充分标识时保留记录，可能有重复。
- 总量由未命中输入、缓存读取、缓存写入和输出组成。推理 Token 已包含在输出内。命中率用缓存读取量除以全部输入量。缺少缓存拆分时保留可信的提供方总量，无法给差额分配价格时单列待定价，其他记录照常计费。
- 默认仅查询本机用量。点击「查询 DeepSeek 余额」后，本次打开期间手动刷新时会同时查询余额，关闭面板后恢复默认。工作线程在本机解析日志，统计接口只返回计量分组和余额，不返回正文、密钥、会话文件名或消息 ID。不同会话根目录的索引互相隔离。手动刷新会立即检查日志变动。
- 余额优先来自桌面登录账号服务。未登录且配置了官方 API 凭据时，宿主凭据服务可提供 `DEEPSEEK_API_KEY` 供官方余额接口查询。如果该变量配置的是第三方凭据，请勿使用余额查询。查询失败仍可显示本地用量。余额和充值入口面向 DeepSeek，筛选公用来源不会切换到单位钱包。费用仅供估算，实际扣款请核对平台账单。

## 开发与维护

TokenReflect 是基于 [lurejewel/dsh-usage-plugin](https://github.com/lurejewel/dsh-usage-plugin) 开发的独立社区项目。初始代码来自[上游 d7923a7](https://github.com/lurejewel/dsh-usage-plugin/commit/d7923a7c32e846c3753bf9be18321ec4528caf73)。再次分发时请保留 [MIT 许可证](LICENSE) 和版权声明。

| 改动 | 入口 |
| --- | --- |
| 事件格式、去重、时段和节假日 | [lib/usage-history.js](lib/usage-history.js) 的 `aggregateSessionLog`、`fingerprint`、`peakAt` |
| 工作线程、扫描超时与缓存 | [lib/usage-service.js](lib/usage-service.js)、[lib/usage-scan-worker.js](lib/usage-scan-worker.js)、[lib/usage-index.js](lib/usage-index.js) |
| 计费、图表和本地设置 | [lib/client.js](lib/client.js) 的 `priceTable`、`officialRate`、`total`、`FeeBreakdown`、`HourlyTrend`、`Calendar`、`RateEditor`、`Dashboard` |
| 请求路由、余额 | [lib/index.js](lib/index.js)、[lib/balance.js](lib/balance.js) |
| 版本与宿主依赖 | [package.json](package.json)、[cordis.patch.yml](cordis.patch.yml) |
| 回归测试 | 源码仓库的 `test/sources.test.mjs`、`test/pricing.test.mjs` 和其他 `test/*.test.mjs` |

`GET /api/dsh-token-reflect/stats?days=7&history=all&fresh=1` 沿用宿主 Connection 的所有者访问限制。`days` 控制兼容旧接口的 1 至 90 天序列。`history=all` 另外返回按日期、提供商、模型、时段、来源依据、明细完整度和是否有缓存写入量汇总的 `usage.activity`，以及 `repeated`、`zero` 和时区信息。`usage.hourly.date` 是今天的北京时间日期，`usage.hourly.rows` 按小时、来源及模型返回 Token 和调用次数。它由同一批已去重记录生成，全天合计时只使用 `usage.activity`，避免重复统计。全历史计价由前端完成，不同币种不做换汇。`GET /api/dsh-token-reflect/balance` 仅查余额。兼容模式下，统计路由默认返回 `balance: null`，附加 `balance=1` 可同时查余额。

面板用 `GET /api/dsh-token-reflect/stats?history=all&live=1` 读取内存快照，后续请求用 `since` 携带上次的 `revision`。没有变化时只返回版本与时间等状态信息。实时模式不查询余额。`GET /api/dsh-token-reflect/catalog` 列出 DSH 的模型标识，附加 `prices=refresh` 可手动核对官网价目。

### 宿主兼容性

DSH 优先检查 `engines.dsh`。所有 `@deepseek-ai/dsh-*` 宿主依赖使用相同范围。上界 `<0.5.0-0` 会排除 0.5.0 的预览版。范围内的升级无需逐版修改清单或启用版本豁免。插件不会改写自身文件。余额查询从宿主提供的 `profileContext.installAnchor` 读取当前 DSH 的准确版本。只查看用量时不会查询余额。

### 离线验证与打包

需要完整源码仓库和 Node.js 24。下例用 DSH 随附的 Node，在源码根目录的 PowerShell 中运行。请按本机位置调整安装路径。

```powershell
$resources = 'C:\path\to\DeepSeek\resources'
$node = Join-Path $resources 'runtime\primary-runtime\dependencies\node\bin\node.exe'
& $node scripts/verify-install.mjs (Join-Path $resources 'app.asar')
```

验证脚本从受信任的桌面安装包中读取所需组件，在临时目录新建独立环境，使用合成日志、模拟余额和独立配置。它会运行单元测试，检查插件管理、宿主权限、加载、停用、重新注册、React 组件和插槽。只有离线插件加载测试的 Node 子进程附带 `--expose-internals`，供 DSH 原生模块解析器核对本地化标题。脚本保留测试目录并打印路径，不会安装到现用 DSH。模拟 DOM 的检查无法覆盖真实桌面窗口的所有样式。

单独运行基础测试或生成运行包时，可使用以下命令。

```powershell
& $node --test test/usage-history.test.mjs test/usage-service.test.mjs test/desktop.test.mjs test/client-boot.test.mjs test/sources.test.mjs test/pricing.test.mjs test/price-catalog.test.mjs test/live-usage.test.mjs
& $node scripts/pack.mjs
```

默认生成 `dsh-token-reflect-0.1.0-beta.2.dev.1.tgz`，目标已存在时会停止，也可在脚本名后指定新的文件路径。运行包包含清单、插件代码、图标、语言文件、中英文说明、演示截图与许可证。测试、开发脚本和 Git 历史保留在源码仓库。可对新宿主直接运行上述验证，检查加载、会话编码、Connection、余额接口和界面插槽。测试中的未来版本号只用于检查范围边界。
