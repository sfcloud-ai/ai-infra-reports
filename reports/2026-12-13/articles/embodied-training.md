# 制造业具身智能训练｜技能跨平台迁移与差速底盘的残差控制

## 本期检索与回看边界

主窗的定向 Atom 查询返回零条，cs.RO 展示页覆盖 94 条中的前 50 条。LeRobot closed PR 查两页，首页更新时间非严格倒序，所见未检出窗内合入。两篇论文均为主窗之前的 72 小时回看。[定向 Atom](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612112220+TO+202612122220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [cs.RO 展示页](https://arxiv.org/list/cs.RO/recent) · [LeRobot 首页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

## OpenSauce 从开发记录复用技能

v1 提交于 12 月 10 日 16:48:52 UTC。作者从已有机器人开发记录蒸馏平台无关的任务技能，并把适配工作交给目标平台的接口与程序。实验涵盖八个仿真平台及两种真实机器人，分开报告仿真到仿真、仿真到实机、实机到实机迁移。作者报告的适配时间是开发和调试口径。[OpenSauce 提交记录](https://arxiv.org/abs/2612.17072) · [OpenSauce v1 正文](https://arxiv.org/html/2612.17072v1)

## 语言指令到差速底盘的轮速修正

v1 提交于 12 月 10 日 16:50:34 UTC。LoRA 适配的语言模块解析指令，确定性解码生成目标速度，残差强化学习控制器根据机载运动信号修正轮速。仿真训练对轮几何做随机化，真机使用已训练的控制器。论文验证的是差速底盘的路径跟踪，跨工位搬运、连续运行与故障恢复仍需独立实测。[L2M-RC 提交记录](https://arxiv.org/abs/2612.17077) · [L2M-RC v1 正文](https://arxiv.org/html/2612.17077v1)
