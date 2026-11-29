# 制造业具身智能训练：两项 168 小时回看的实机验证

## 主窗查询与回看范围

指定的 arXiv 机器人学习检索在 24 小时主窗和 72 小时回看均返回零条。LeRobot 已关闭 PR 首页越过主窗下界，所查范围内无主窗合入。扩到 168 小时后，arXiv 首屏读到 28 条中的 20 条。本页采用其中两篇 v1 作者原文。[主窗](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611272220+TO+202611282220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611252220+TO+202611282220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [168 小时](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611212220+TO+202611282220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [LeRobot 列表](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed)

## Co-World 用未同步的配对数据训练

Co-World v1 首发于北京时间 11 月 25 日 20:54:52，属于 168 小时回看。训练使用配对但未同步的人与机器人数据流。表 2(b) 中，CoWM 在两个实验平台的实机任务分别成功 50/75 和 46/75。作者列出重遮挡和缺少力感知等限制。[Co-World 论文 v1](https://arxiv.org/html/2611.34302v1)

## Ground Your Steps 比较固定采样预算

Ground Your Steps v1 首发于北京时间 11 月 25 日 18:44:48，同属 168 小时回看。研究调整扩散采样时间步，实机为 ROKAE AR5 双臂，包含三项操作任务。作者在 3 和 4 次函数评估的实机对照中，报告 π0.5 的汇总成功率从 67.7% 提高到 69.5%。[Ground Your Steps 论文 v1](https://arxiv.org/html/2611.34148v1)

两篇论文各有自己的任务和对照条件。当前能核到的是实验室实机结果，产线节拍、维护开销和长期运行仍缺对应验证。
