# 具身训练｜DexLoop 在实机上练习，ForceLab 在仿真中比较力觉输入

## 主窗检索范围

北京时间 12 月 18 日 06:20 至 19 日 06:20，[定向论文检索](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612172220+TO+202612182220%5D&sortBy=submittedDate&sortOrder=descending&start=0)返回零条。72 小时查询第一次未发出，随后同一查询成功读取 46 条中的 30 条。机器人分类读取 107 条中的 50 条。LeRobot 首页时间顺序不单调，已续读第二页。这些样本不足以判断整个专题没有更新。[72 小时查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612152220+TO+202612182220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [cs.RO 目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot 首页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

以下两篇 v1 的首次提交均早于主窗，按 **72 小时回看** 处理。

## DexLoop｜单任务后训练与系统并行度

DexLoop 把人在回路的干预接入在线后训练。在 Dexmal Mirror 实机上，作者分别对单项任务做后训练。RoboChallenge Table30 V2 中选取的 10 项任务平均自主成功率为 95.0%，另外 16 项长程、柔性物体和接触等任务为 93.1%。两组任务应分开读，不能当成一个策略同时掌握全部任务的成绩。[DexLoop 提交记录](https://arxiv.org/abs/2612.29272) · [论文 v1](https://arxiv.org/html/2612.29272v1)

作者另做了 1 至 16 台设备并行和注入客户端故障的系统试验。实际部署时应分开记录机器人练习、人工接管、复位和等待更新的时间。并行规模和任务成功率都不能直接换算成产线节拍。

## ForceLab｜力觉历史与有无力觉是两种对照

ForceLab 在八个仿真任务上固定架构，多步力输入相对单步力输入让平均成功率提高 11.50 个百分点。换成无力觉基线时，Diffusion Policy 和 GR00T N1.7 分别提高 24.38 和 23.50 个百分点。三项增幅的基线不同，不能相加。这组结果仍需在真实传感器噪声和控制延迟下验证。[ForceLab 提交记录](https://arxiv.org/abs/2612.28978) · [论文 v1](https://arxiv.org/html/2612.28978v1)
