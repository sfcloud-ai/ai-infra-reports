# 制造业具身智能训练｜主窗巡检与两篇后训练回看

## 实际查询与缺口

主窗及 72 小时 Atom 对本期实际筛词均返回 0。LeRobot 的 closed PR 只读首屏，更新时间非单调且有下一页。另读 arXiv 12 月 4 日 cs.RO 目录 50/127；目录日独立于作者提交时点。以下两篇按各自 v1 提交时点归 168 小时回看。[主窗 Atom](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612052220+TO+202612062220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时 Atom](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612032220+TO+202612062220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [LeRobot 首屏](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [12 月 4 日 cs.RO 目录](https://arxiv.org/list/cs.RO/recent)

## 168 小时背景｜LoopEngine

作者 v1 提交于 12 月 3 日 17:41:07 UTC。递归后训练先从当轮成功 rollout 自模仿，再用当轮其余结果与上一轮同组二元结果形成跨轮相对反馈。上一轮结果用于构造训练参照，独立评估 rollouts 不参加训练。作者把 PiPER、Franka 实机实验与 LIBERO、RoboTwin 仿真分开，两种实机平台按每任务 100 条示范配置。证据覆盖实验室数据收集与评估协议。[提交元数据](https://arxiv.org/abs/2612.06147) · [作者 v1 正文](https://arxiv.org/html/2612.06147v1)

## 168 小时背景｜DexTacHIL-RL

作者 v1 提交于 12 月 3 日 14:08:19 UTC。在四项实验室任务的触觉对纯视觉消融中，作者报告四任务平均成功率 43%→90%，四任务平均训练时间减少 26%。部分任务按顺序拆子策略并相加各阶段时间，另有独立的用户遥操作对照。厂内物件分布、产线节拍和安全条件仍需实机再验。[提交元数据](https://arxiv.org/abs/2612.05756) · [作者 v1 正文、消融与分段口径](https://arxiv.org/html/2612.05756v1)
