# 失败动作回放到哪一步，机器人才能学会纠错？

## 同一段失败可以教两件事

It Takes Two 提出的 RoboITT 先重置环境，回放到选定状态。第一次可选在可见失误之前接管，教策略预防错误。另一次从失误出现时接管，教它恢复。实机上由人或策略接管，训练时屏蔽原样回放的动作和局部缺陷，让保留下来的片段与示范、早先的纠正数据一起参与更新。[论文摘要](https://arxiv.org/abs/2612.51119v1) · [评估表](https://arxiv.org/html/2612.51119v1)

作者在五项实体机器人任务上，每项任务、每个策略试验 20 次。平均成功率从初始的 14% 升至第一轮更新后的 67%，第二轮为 84%。另在 RoboTwin 2.0 的 50 项仿真任务中，每种设置下每项任务、每个策略各试 100 次。Clean 从 70.68% 升至 83.28%，Random 从 43.74% 升至 57.14%。场景与指令条件不同，这些结果不能换算为产线成功率。

## 专家来不及接管时，还有哪些训练信号？

CFG-DAgger 在失败之前标记分叉点，把局部偏离作为负例，只对部分失败收集遥操作纠正。推理时用无分类器引导让动作远离失败方向。[摘要](https://arxiv.org/abs/2612.51021v1) · [方法](https://arxiv.org/html/2612.51021v1)

FlowTether 研究在线策略蒸馏，分别处理单次动作生成中多步去噪的误差，以及连续执行后机器人状态的偏移。它保留学生模型结构和原有采样器，调整监督与采集方式。[摘要](https://arxiv.org/abs/2612.50536v1) · [方法](https://arxiv.org/html/2612.50536v1)

三篇均于 12 月 31 日 UTC 在主窗前提交，仅作 72 小时回看。主窗定向查询返回 0 条，回看两页共 38 个不同编号。LeRobot 已关闭 PR 第一页跨过主窗下界。[主窗](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612312220+TO+202701012220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [回看第一页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612292220+TO+202701012220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [第二页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612292220+TO+202701012220%5D&sortBy=submittedDate&sortOrder=descending&start=30) · [机器人目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed)
