# 制造业具身智能训练｜两项实机研究怎样使用示范和历史数据

## 主窗检索范围

截至北京时间 12 月 11 日 06:20，24 小时定向 Atom 查询返回零条。12 月 10 日 cs.RO 目录读到 107 条中的 50 条。LeRobot 的两页记录中，第二页已越过主窗下界，首页日期排序有异常。目录覆盖仍不完整。[定向检索](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612092220+TO+202612102220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [cs.RO 目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot 首页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

## 72 小时回看｜DEPO 如何减少目标工位的示范需求

DEPO v1 提交于 12 月 9 日 17:36 UTC。训练先用示范环境的数据预训练动力学模型和价值函数，再借助两者提供的梯度适应目标环境。目标环境不追加示范，部署时只运行策略。实机使用 Franka FR3、侧置与腕部相机，由人判定成功。[DEPO 提交记录](https://arxiv.org/abs/2612.15351) · [DEPO v1 正文](https://arxiv.org/html/2612.15351v1)

餐具放置和插头任务在目标环境分别训练 180 和 95 回合，耗时 75 和 54 分钟，包含轨迹采集、复位及更新。作者分别评估 30 次，成功 29 次（96.7%）和 22 次（73.3%）。基线对照按训练回合数进行。若转向生产线，还要另测每次操作用时、换型后的失败恢复和长时间运行稳定性。

## 72 小时回看｜Atom-0.5 怎样混合多种训练数据

Atom-0.5 v1 提交于 12 月 9 日 15:44 UTC。两阶段共约 6,100 小时、14 个数据集，包括人类第一视角视频、真实机器人数据和仿真。两阶段各自有 15% 的数据时长来自历史数据。模型通过联合注意力和流匹配训练视频与动作专家。[Atom-0.5 提交记录](https://arxiv.org/abs/2612.15177) · [Atom-0.5 v1 正文](https://arxiv.org/html/2612.15177v1)

论文分列四组仿真和 18 项现实任务，实机包括 Piper 双臂、FR3 与双臂 ARX X5。6,100 小时描述训练数据量，工厂验收还需按目标机器人、物体分布和操作节拍重新测量。
