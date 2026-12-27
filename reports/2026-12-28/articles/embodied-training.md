# 接触前先调整动作块，机器人能否少用力？

## 训练追求成功，执行前再检查接触代价

机械臂一次规划多步动作，可以利用连续动作之间的关系。但在接触物体时，起始位姿偏一点，后面的动作就可能压得过重。12 月 24 日 07:55:10 UTC 首次提交的 Constrained Chunking 把这个问题放到动作发出前处理。它只属于本期 168 小时回看。[论文首投](https://arxiv.org/abs/2612.40531) · [方法与实验](https://arxiv.org/html/2612.40531v1)

策略先给出一段动作。可微分的成本评价器估计整段动作的累积代价，对预测风险较高的动作块做调整。系统保存调整后的动作供后续策略更新，让训练逐渐吸收这些执行时的修正。

作者在四项机器人实机任务中报告，预测越界次数和峰值接触力下降，成功率保持，摘要将总体收敛速度概括为对照的约 1.5 倍。正文列出一个例外，三叉插入任务中 Q-Chunking 收敛稍快，但峰值接触力高得多。这组数据描述实验室训练。生产线上的单次操作时间还取决于推理、运动、复位和异常处理，不能用收敛速度换算。

## 检索范围

截至北京时间 12 月 28 日 06:20，定向 arXiv 查询在主窗及 72 小时内均返回 0 条。LeRobot 列表已跨过主窗下界。扩展至 168 小时后，四页合计 99 个不同论文编号。另查机器人目录定位两篇论文，其中 2612.41192 已刊，本期不重复计入。[主窗](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612262220+TO+202612272220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612242220+TO+202612272220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [LeRobot](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [机器人目录](https://arxiv.org/list/cs.RO/recent) · [已刊论文](https://arxiv.org/abs/2612.41192) · [实验记录](https://arxiv.org/html/2612.41192v1)

168 小时查询原页见[第一页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612202220+TO+202612272220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [第二页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612202220+TO+202612272220%5D&sortBy=submittedDate&sortOrder=descending&start=30) · [第三页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612202220+TO+202612272220%5D&sortBy=submittedDate&sortOrder=descending&start=60) · [第四页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612202220+TO+202612272220%5D&sortBy=submittedDate&sortOrder=descending&start=90)。
