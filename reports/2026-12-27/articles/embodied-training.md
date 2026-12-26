# 触觉怎样帮助操作，更多视频示范能否提高成功率？

本期主窗截至北京时间 12 月 27 日 06:20。定向 arXiv 查询返回 0 条，扩到 72 小时有 19 条。LeRobot 第一页已跨过主窗下界，机器人目录仍未查全。以下两篇 v1 均在 12 月 24 日提交，只作回看。[主窗查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612252220+TO+202612262220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612232220+TO+202612262220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [机器人目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot 列表](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed)

## SuTaR 把代理指导留在训练阶段

机器人接触物体后，视觉不容易分辨细小的滑动。SuTaR 用触觉调整原策略的动作，训练时引入代理指导，部署时移除代理。六项 UniVTAC 仿真任务按每种方法、每项任务 100 次试验等权平均。以 GR00T 和 SmolVLA 为基础的方案平均成功率分别为 72% 和 69%。[SuTaR 首投](https://arxiv.org/abs/2612.40558v1) · [实验全文](https://arxiv.org/html/2612.40558v1)

三项实机任务中，每种方法在每项任务上各试 25 次。SuTaR-G 平均成功率为 62.7%，去掉代理指导的触觉残差适配 TRA-G 为 49.3%，GR00T 为 26.7%。这组对照能检验指导信号的贡献，连续生产中的故障恢复和长期磨损仍需另测。

## WAM 在更多示范和更多训练轮次之间取舍

RoboCasa 仿真中，作者从 2 倍示范、训练 10 轮改为 4 倍示范、训练 5 轮。W-WAM 成功率从 60.25% 升至 64.92%，Q-VLA 从 57.25% 降至 51.50%。同样分配训练预算，两种方法的变化方向相反。把结果用于实机采集决策前，还需在相同机器人与任务上复验。[WAM 首投](https://arxiv.org/abs/2612.41454v1) · [仿真对照](https://arxiv.org/html/2612.41454v1)
