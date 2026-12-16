# InfraIndex

[打开网站](https://jjd200099-crypto.github.io/agent-infra-observatory/) · [同行对比](https://jjd200099-crypto.github.io/agent-infra-observatory/#compare/2) · [自动更新记录](https://github.com/jjd200099-crypto/agent-infra-observatory/actions/workflows/daily.yml)

InfraIndex 按连续 28 天统计 Agent 基础设施项目的主 SDK 下载量。项目详情支持自选日期和同业对比。净增是本期下载量减去此前等长时段的下载量。CI 构建和间接依赖也会计入下载次数，不能据此推算用户数或 API 调用次数。

在“下载趋势”里勾选同行，可以同时查看[各项目的主 SDK 下载量](https://jjd200099-crypto.github.io/agent-infra-observatory/#project/LangChain?p=Vercel+AI+SDK&p=Claude+Agent+SDK)或[各母公司的产品合计](https://jjd200099-crypto.github.io/agent-infra-observatory/#company/LangChain?p=Anthropic&p=OpenAI)。切换时间和指标时，所有曲线一起更新。复制网址可以分享当前选择。

默认显示总量。切换到 npm 或 PyPI 后，榜单、趋势图和导出文件都只统计该来源。未跟踪某个来源的项目不计入对应分榜。原文只提供总量，原文同期的分榜由本站按相同日期复算。

[全量对比](https://jjd200099-crypto.github.io/agent-infra-observatory/#compare/14?p=Exa&p=Tavily&p=Parallel&metric=share)用当前赛道全部已跟踪项目的下载量作分母。即使只勾选一个项目，分母也不变。切换 npm 或 PyPI 时，只纳入该来源有主包记录的项目。跨赛道项目不参与当前赛道的占比计算。母公司详情以母公司榜中该来源有记录的全部公司为分母。

折线默认显示最近 7 天的占比，图例按整个区间的下载量计算占比和较前期变化的百分点。全量仅覆盖本站已跟踪的样本。分母为零或数据不完整时，对应占比留空。导出的 CSV 包含分母的范围和下载量，便于复算。

项目详情、母公司和同行对比默认显示全部历史，并开启“7 日平均”。全部时段没有等长的前期，缩短范围后可查看净增和环比。取消勾选可看原始日数据。分享链接会保留自选日期和平均设置，选择“全部”时链接会随每日更新纳入新数据。

开启“7 日平均”后，趋势图按当天及此前 6 天计算日均下载量，日期范围开始前的记录也参与计算。每日净增比较本期和前期对应的 7 日均值，累计净增逐日累加这些差值。全量对比使用项目最近 7 天的下载量除以同一时段的全量。缺少完整 7 天记录的点留空。图例和明细表仍按原始数据统计，CSV 另附平滑后的数值。

## 数据范围

分类和历史榜单来自郎瀚威 Will 的[《Will’s Agent Infra 数据 2026 年 11 月》](https://mp.weixin.qq.com/s/6x7I2l8TNi99w0YVkmZ0SA)。原文统计 27 个赛道、707 个项目，公开了其中 198 个项目的独立数据。本站按原榜精度核对下载量和环比后，选取对应的 SDK。样本覆盖原期下载量约 96.2%。另有 10 条产品线只按母公司合计推定，单独计入母公司榜。作者未公开完整包名表，本站的对应关系可能有误。

滚动榜数据来自 [npm 下载统计](https://github.com/npm/registry/blob/main/docs/download-counts.md) 和 [ClickPy 的 PyPI 日表](https://clickpy.clickhouse.com/)，使用 UTC 日期。项目图标来源见 [sources.json](dist/marks/sources.json)。Inter 字体许可见 [Inter-LICENSE.txt](dist/Inter-LICENSE.txt)。

## 每日更新

GitHub Actions 每天北京时间 17:23 触发一次，实际启动时间可能略有延迟。任务先检查 npm 最新统计日，再补齐两端从上次截止日之后的所有日期。接口限流会退避重试。缺少记录时，只发布连续完整的日期，不把空值当作零。原文榜单保持不变。

任务会核对原期榜单，检查新数据，再向 main 写入每日记录并部署 dist 目录。新数据未到时仅更新检查时间。任务失败时，线上页面保留上次成功发布的版本。仓库所有者可以在 Actions 页选择 Run workflow 立即重试。

## 本地验证

使用 Node.js 24，无需安装第三方依赖。以下命令分别运行数据测试、检查榜单和预览页面。

```sh
node --test scripts/*.test.mjs
node check.mjs
python3 -m http.server 8080 --directory dist
```

运行 `node scripts/update.mjs` 可在本地联网检查最新数据。部署使用仓库自带的 GitHub Actions 权限，不需要个人访问令牌。
