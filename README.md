# InfraIndex

[打开网站](https://jjd200099-crypto.github.io/agent-infra-observatory/) · [同行对比](https://jjd200099-crypto.github.io/agent-infra-observatory/#compare/2) · [自动更新记录](https://github.com/jjd200099-crypto/agent-infra-observatory/actions/workflows/daily.yml)

InfraIndex 按连续 28 天统计 Agent 基础设施项目的主 SDK 下载量。项目详情支持自选日期和同业对比。净增是本期下载量减去此前等长时段的下载量。CI 构建和间接依赖也会计入下载次数，不能据此推算用户数或 API 调用次数。

在“下载趋势”里勾选同行，可以同时查看[各项目的主 SDK 下载量](https://jjd200099-crypto.github.io/agent-infra-observatory/#project/LangChain?p=Vercel+AI+SDK&p=Claude+Agent+SDK)或[各母公司的产品合计](https://jjd200099-crypto.github.io/agent-infra-observatory/#company/LangChain?p=Anthropic&p=OpenAI)。切换时间和指标时，所有曲线一起更新。复制网址可以分享当前选择。

默认显示总量。切换到 npm 或 PyPI 后，榜单、趋势图和导出文件都只统计该来源。未跟踪某个来源的项目不计入对应分榜。原文只提供总量，原文同期的分榜由本站按相同日期复算。

勾选两个或更多项目后，可切换到[组内占比](https://jjd200099-crypto.github.io/agent-infra-observatory/#compare/14?p=Exa&p=Tavily&p=Parallel&metric=share)。折线按天计算，图例显示本期下载量占勾选项目合计的比例，以及较前期变化的百分点。有项目未跟踪当前来源时，组内占比暂停显示，避免无意间改变比较范围。占比上升也可能是同行下载量下降导致的。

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
