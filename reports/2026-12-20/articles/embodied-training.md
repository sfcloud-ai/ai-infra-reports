# 示范怎么筛，人类视频怎么用

## 主窗检索范围

本次定向查询在 24 小时主窗返回零篇，扩到 72 小时返回 23 篇。另读 cs.RO 近况前 50 条。LeRobot 的关闭请求首页时间顺序有交错，第二页已越过主窗下界，仍可能漏项。下面两篇按 v1 首次提交列入回看，不能据这次检索断言领域没有新进展。

[主窗查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612182220+TO+202612192220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [cs.RO 近况](https://arxiv.org/list/cs.RO/recent) · [LeRobot 第一页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [72 小时查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612162220+TO+202612192220%5D&sortBy=submittedDate&sortOrder=descending&start=0)

## 72 小时回看 · FOCUS

12 月 17 日 18:56 UTC 提交的 2612.29411 按可观测性筛选示范。机器人从当前观察里能否分辨该执行哪个动作，是筛选数据时的关键问题。作者在两个仿真和四个实机任务上合计保留 60% 的示范，六任务平均闭环成功率比全量训练高 20.5 个百分点。这个平均值不能直接当作四个实机任务各自的增幅。12 月 1 日记录中有同名缩写，论文编号不同。[FOCUS 摘要](https://arxiv.org/abs/2612.29411) · [v1 正文](https://arxiv.org/html/2612.29411v1)

## 72 小时回看 · EgoCraft

12 月 17 日 18:38 UTC 提交的 2612.29351 将第一视角人类视频、少量机器人数据和公开数据联合用于训练。作者在 RoboCasa365 和 GR1 Tabletop 上分别报告 58.56% 和 87.08% 的成功率。两项均为仿真，实机迁移另做验证。评估工厂适用性仍须在具体工位复测物体变化、连续操作和失败恢复，不能把仿真成功率当作产线良率。[EgoCraft 摘要](https://arxiv.org/abs/2612.29351) · [v1 正文](https://arxiv.org/html/2612.29351v1)
