<p align="center"><img src="icon.svg" width="68" height="68" alt=""></p>

<h1 align="center">TokenReflect</h1>

<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong></p>

<p align="center">Track token usage and costs for personal and shared APIs in DeepSeek Harness.</p>

<p align="center"><a href="https://github.com/SheenaAsuka/TokenReflect/releases/download/v0.1.0-beta.2/dsh-token-reflect-0.1.0-beta.2.zip"><strong>Download beta.2</strong></a> · <a href="https://github.com/SheenaAsuka/TokenReflect/archive/refs/heads/main.zip"><strong>Download development ZIP (main)</strong></a> · <a href="https://github.com/SheenaAsuka/TokenReflect/releases/tag/v0.1.0-beta.2">Release notes</a> · <a href="README-zh.md">Developer guide (中文)</a> · <a href="https://github.com/SheenaAsuka/TokenReflect/issues">Report an issue</a></p>

**Using DSH 0.3.0-rc.4 or 0.4.x?** [Download the development ZIP](https://github.com/SheenaAsuka/TokenReflect/archive/refs/heads/main.zip), extract it and select `TokenReflect-main` in **插件 → 添加插件** (Plugins → Add plugin). Release beta.2 supports only 0.3.0-rc.2 and 0.3.0-rc.3.

The development build declares `>=0.3.0-rc.2 <0.5.0-0`. We tested DSH 0.3.0-rc.2, rc.3, rc.4 and 0.4.0-rc.1 on Windows. Later 0.3.x and 0.4.x builds can pass the version check without a manifest edit. Host API changes may still require a plugin update. The range excludes 0.5.0 and its prereleases.

## When did usage peak today?

Open **用量总览** (Overview) and select **今天** (Today). In this example, blue represents the personal account and green represents the shared API. Select a bar to see the hour’s call count and tokens by source. If you switch APIs mid-session, TokenReflect can still separate calls when DSH logs distinct provider IDs.

![Hourly token usage by provider. The busiest hour was 15:00–16:00, with 251,280 tokens across both sources.](docs/screenshots/today.png)

**Why does a free API show ¥1.00?** That’s what the shared usage would cost at the model’s published rates. The personal account costs an estimated ¥3.08 and the shared API costs ¥0. The dashboard shows **¥3.08 in estimated spend** (预计支出) and **¥4.08 as the reference total** (参考总费用).

> All screenshots show the plugin running in isolation with fictional sources and synthetic usage records. The usage figures, costs and custom rates are examples.

## Install

| Download | Folder to select in DSH | What you get |
| --- | --- | --- |
| [Release beta.2](https://github.com/SheenaAsuka/TokenReflect/releases/download/v0.1.0-beta.2/dsh-token-reflect-0.1.0-beta.2.zip) | `package` | For DSH Desktop rc.2 and rc.3 on Windows. The [release page](https://github.com/SheenaAsuka/TokenReflect/releases/tag/v0.1.0-beta.2) includes a TGZ and SHA-256 checksums. |
| [Development build (main)](https://github.com/SheenaAsuka/TokenReflect/archive/refs/heads/main.zip) | `TokenReflect-main` | Tested on Windows with DSH Desktop 0.3.0-rc.2, rc.3, rc.4 and 0.4.0-rc.1. Includes live usage updates, model detection and optional price sync. |

1. Extract the ZIP to a new folder you can keep in place. In **插件 → 添加插件** (Plugins → Add plugin), paste the full path to the folder in the table. It must directly contain `package.json`, `cordis.patch.yml`, `lib` and `locale`. Both builds run without compilation or an API key.
2. Check the package name `dsh-token-reflect`. Both builds share a plugin ID and local rate settings. Disable the previous copy before switching. Restart DSH if prompted and open **TokenReflect** in the sidebar.
3. The development ZIP is a snapshot of `main` when you download it. Installed copies do not update automatically. To try a newer commit, download a fresh ZIP, extract it to a new folder and switch the plugin path.

If you already installed a development ZIP, download it again. Updating DSH alone leaves your local plugin manifest unchanged. TokenReflect reads existing local history. Recreate aliases, groups and rates from other plugins in **来源与费率** (Sources and rates).

## From a weekly trend to a single day

Select **7 天** (7 days) and **模型明细** (Model details) to compare input, cache usage, output and costs by model and source. Here, the shared API accounts for **56.4%** of all tokens over seven days and **¥0.00** in estimated spend. Click a daily bar to open that date in the calendar.

![Seven days of usage. The shared API handled 3.89 million tokens and the personal account handled 3.02 million.](docs/screenshots/week.png)

In **消耗日历** (Usage calendar), switch between **Token 用量** (tokens), **参考费用** (reference cost) and **预计支出** (estimated spend). Darker cells mean higher values. Selecting November 27 shows how the day’s 69 calls split across models. Click it again to return to the monthly totals.

![November heatmap with the 27th selected. The table breaks down calls, cache reads and both cost estimates by model.](docs/screenshots/calendar.png)

## New on main

### Live usage updates

The plugin builds a usage index in memory when DSH loads it. The first scan can take several seconds. Once ready, the panel opens on the latest counters. Appended log batches update the index. While visible, the panel checks for local changes every half second and recalculates costs when DSH records usage. Streaming text alone does not count as a billable event. Checks pause when the panel is hidden or closed.

Usage checks never query the account balance. Balance and price checks run independently. The usage index stays in memory for the lifetime of the plugin.

### Model detection and optional price sync

Open **来源与费率** (Sources and rates) and pick a provider. **已识别模型** combines models registered in DSH with previously used models. The list refreshes on opening and every 30 seconds while visible. If an adapter has no directory, the model appears when DSH logs its first usage.

Enable **自动同步官方价** (off by default) for 12-hour checks while the panel is visible, or click **同步官方价** for a one-time check. Newly detected models from supported vendors with no known price may prompt an earlier check. Only the public mainland China price pages for [Kimi](https://platform.kimi.com/docs/pricing/chat), [DeepSeek](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) and [MiniMax](https://platform.minimax.cn/docs/pricing/overview) are requested. The plugin sends no model list, usage, gateway URL or keys. Changes apply from the day detected in Beijing time. Failed checks keep the last known rates. Unmatched models stay unpriced.

Kimi K3.1 Pro HighSpeed starts at ¥26 for uncached input, ¥1.30 for cache reads, ¥26 for cache writes and ¥136 for output per million tokens. DSH omits cache duration, so estimates assume five minutes and can understate one-hour writes. Sync preserves free and custom spending rules. Select **跟随官方参考价** to use list prices for spending.

## Set rates for each API

The desktop account and official DeepSeek API default to **个人** (Personal). New third-party providers start in **其他** (Other) with **待定价** (Unpriced) status.

- **Free gateway** — Select a provider with no rate rules and click **设为公用免费来源** (Mark as free shared source). From its first recorded use, every model on this provider counts toward usage with zero estimated spend. Supported models still show their reference cost.
- **Paid gateway** — Save the name and group, select the model and effective date, then choose **自定义固定费率** (Custom fixed rate). Enter the four prices per million tokens and click **保存费率** (Save rate). Model-specific rules take precedence over provider defaults.

The example below sets a new rate for Flash alone, starting December 1. Saving it keeps the previous free rate for November.

![The rate editor for fictional provider demo-shared shows the effective date, currency and prices for uncached input, cache reads, cache writes and output.](docs/screenshots/pricing.png)

| Figure | How it’s calculated |
| --- | --- |
| Estimated spend | Apply the configured provider and model rates to all priced calls, including the Other group. |
| Reference total | Add personal costs to the cost of shared usage at published model rates. The Other group is shown separately. |

The built-in price snapshot was checked on 2026-12-17 and covers selected Kimi, [DeepSeek models](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) and [MiniMax M4 variants](https://platform.minimax.cn/docs/pricing/overview). Days and peak hours follow Beijing time (UTC+8). CNY and USD are totaled separately. Unpriced calls count toward usage, while cost totals include only priced calls. Check your provider’s bill for actual charges.

## Data and privacy

- TokenReflect reads local DSH session logs in JSONL and Zstandard formats. It sends no logs, keys or telemetry to the maintainer. Histories on different devices stay separate. Multiple keys sharing one provider ID cannot be distinguished.
- Usage statistics are local by default. **查询 DeepSeek 余额** (Check DeepSeek balance) contacts DeepSeek and enables balance checks on manual refresh until the panel closes. When signed out, DSH may supply `DEEPSEEK_API_KEY`. Avoid balance checks if that variable contains a third-party credential.
- When [reporting an issue](https://github.com/SheenaAsuka/TokenReflect/issues), include your OS, DSH and plugin versions, steps to reproduce and a redacted error message. Hide accounts, balances, provider IDs, keys and gateway addresses in screenshots. Keep raw session files private.

## Development and credits

The [developer guide in Chinese](README-zh.md) covers pricing, log coverage, offline tests with Node.js 24 and packaging. TokenReflect is an independently maintained community project based on [lurejewel/dsh-usage-plugin](https://github.com/lurejewel/dsh-usage-plugin). It retains the original [MIT license](LICENSE).

[简体中文](README.md) · [Back to top](#tokenreflect)
