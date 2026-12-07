# 制造业具身智能训练｜主窗巡检与两篇实验室回看

## 主窗范围

本期 arXiv Atom 的定向筛词实返零条，cs.RO 日列表读到 50/74。LeRobot closed PR 第二页过主窗下界，首屏更新时间有局部逆序。#5584 为移动底座遥操线索，另两项合到集成分支，这三项均未以训练增量入选。[主窗 Atom](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612062220+TO+202612072220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [cs.RO 日列表](https://arxiv.org/list/cs.RO/recent) · [LeRobot 首屏](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

## 168 小时回看｜LiteVA 与 TempoLAM

LiteVA v1 提交于 12 月 4 日 16:10:25 UTC。作者模型为 9.54M 参数，Franka FR3 工位四任务各 25 次，共成功 67/100，圆柱插入表现较低。仿真场景与 FR3 实机分列。14.2 ms 端到端延迟来自 Jetson AGX Orin 上以 BF16 TensorRT 跑仿真任务 checkpoint 的 50-action chunk。用在工位时仍要验证相机、末端执行器、任务分布和生产节拍。[LiteVA 提交元数据](https://arxiv.org/abs/2612.07734) · [LiteVA v1、试验和延迟口径](https://arxiv.org/html/2612.07734v1)

TempoLAM v1 提交于 12 月 4 日 18:10:48 UTC。因果事件内容编码器用来辨别视觉事件，时序对齐单独建模。RoboCasa365／RoboDojo 指标来自仿真。原文另列 AgileX Piper 实验室实机对照，适配实机时另微调 θ。工厂产线的任务分布、节拍和安全条件仍须验证。[TempoLAM 提交元数据](https://arxiv.org/abs/2612.07906) · [TempoLAM v1 与仿真条件](https://arxiv.org/html/2612.07906v1)
