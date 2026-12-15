# 具身训练｜LeRobot 修复跨批评测记录，如何识别缺失回合？

12 月 14 日（UTC），LeRobot 合入 #4538。当回合数大于批量时，旧版每次 rollout 都创建数据集，第二批可能因目录已存在而中断。修复后，评测开始时统一创建，各批追加，最后统一收尾。中断时清掉未完成回合的缓冲，达到最大步数的回合则保留。[PR #4538](https://github.com/huggingface/lerobot/pull/4538) · [合入补丁](https://api.github.com/repos/huggingface/lerobot/pulls/4538/files?per_page=100)

验收时可以用批量 1 跑两回合，再用两个环境跑四回合，核对各环境的回合编号、帧数和终止原因。单独中断一次，确认先前完成的记录仍可读取。达到步数上限只表示回合结束，统计任务成功率还需读取任务判定。

## 168 小时回看｜何时干预，怎样判断放置质量

**PLAMI**（12 月 11 日 18:59 UTC，v1）让视觉语言模型为冻结的视觉语言动作策略拆分任务，依据执行反馈选择干预时机。相较只用基本观察和控制工具的智能体，作者在 RoboCasa365 报告成功率提高 16.7 个百分点、推理成本降至约 1/3.6。论文另测 UR5 实机，这组增益仅对应仿真。[PLAMI 提交](https://arxiv.org/abs/2612.19034) · [论文原文](https://arxiv.org/html/2612.19034v1)

**Sound2Place**（12 月 11 日 11:54 UTC，v1）用接触声音构造轻放奖励，再训练稳定放置并在实机上限制残差修正范围。仿真用物理标准，实机采用声音标准。若工位要求控制碰撞力，应对不同材质同步采集接触力和声音，先检查安静放置是否也符合受力上限。[Sound2Place 提交](https://arxiv.org/abs/2612.18391) · [方法与实验](https://arxiv.org/html/2612.18391v1)

## 检索范围

24 和 72 小时的定向查询均返回零条。cs.RO 列表只读 90 条中的前 50 条，LeRobot 第一页有顺序异常，第二页已越过主窗下界，仍可能遗漏。[定向查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612132220+TO+202612142220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612112220+TO+202612142220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [机器人目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)
