# 制造业具身智能训练｜主窗巡检与 SuGA 实验室回看

## 主窗状态与未查范围

北京时间 12 月 4 日 06:20 至 12 月 5 日 06:20，本期 arXiv Atom 的 cs.RO 操作、机器人学习及 VLA 关键词组合返回 0 条。LeRobot 已读按更新时间排序的 closed PR 两页，各 35 条，首屏有局部逆序。72 小时论文回看共报 70 条，实际只读首屏 30 条，剩余页和 168 小时范围留缺。[主窗 Atom 原查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612032220+TO+202612042220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [LeRobot 第一页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&page=1&per_page=35&sort=updated&state=closed) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=35&sort=updated&state=closed) · [72 小时 Atom 首屏](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612012220+TO+202612042220%5D&sortBy=submittedDate&sortOrder=descending&start=0)

## 72 小时回看｜SuGA v1

SuGA v1（arXiv:2612.06289v1）北京时间 12 月 4 日 02:55:48 发布，早于主窗。作者在多任务后训练中联合调度任务与噪声步，按模块对梯度做门控，并配合任务 LoRA。在 ABC-Real 的实验室双臂平台上，相对同骨干的多任务训练，π0.5 三任务平均严格成功率（SR）由 20.0% 升到 55.0%，XR-1 由 55.0% 升到 66.7%。I2RT YAM-Ultra 工作站上的匹配实机试验每任务进行 20 次。原表另列进度（progress）指标。产线节拍、物件分布与安全条件仍待现场复核。[作者 v1 正文、实机对照和评分规则](https://arxiv.org/html/2612.06289v1)
