# 同样是插装，仿真控制与实机适应各验证了什么？

## 在模拟器里闭合控制回路

GraphSim 于 12 月 30 日 18:51:43 UTC 首投。它把接触场景表示成由物体或网格节点构成的图，利用节点之间的消息传递预测刚体运动。研究者可以固定编码、处理和解码流程，替换建图方法或解码设置，比较不同模型。[GraphSim 首投](https://arxiv.org/abs/2612.49119v1) · [论文正文](https://arxiv.org/html/2612.49119v1)

插装时，控制器要决定下一步怎样移动，还需要估计当前接触状态。作者将模拟器接入模型预测控制器（MPC）和粒子滤波器，前者负责控制，后者负责估计状态。这里验证的是模拟插装，不能由此给出实机成功率。

## 在实体机器人上选择策略

RoBOReL 于 12 月 29 日 08:23:59 UTC 首投。作者提出离线元强化学习方法，希望用同一批交互数据评估不同策略检查点，减少为选模型额外占用机器人的时间。摘要提到仿真和实机插装。HTML 全文入口返回 404，试验次数、成功率及具体适用条件未核实。[RoBOReL 摘要](https://arxiv.org/abs/2612.46184v1)

要把两种结果放在一起比较，还需统一插装公差、初始偏差、失败后的复位规则和实机交互预算。

## 检索范围

截至北京时间 1 月 1 日 06:20，主窗定向 arXiv 查询返回 0 条。向前回看 72 小时，两页共 36 个不同编号。LeRobot 已关闭 PR 第一页跨过主窗下界，具身目录仍未查全。两篇均只作回看。[主窗](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612302220+TO+202612312220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [回看第一页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612282220+TO+202612312220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [第二页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612282220+TO+202612312220%5D&sortBy=submittedDate&sortOrder=descending&start=30) · [机器人目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed)
