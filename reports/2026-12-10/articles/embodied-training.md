# 具身训练｜实机评估、仿真和训练证据各自能说明什么

主窗定向 Atom 查询返回 0 条。12 月 9 日 cs.RO 目录读到 50/124 条。LeRobot 读了两页，首屏未按更新时间全局倒序。#5609 与 #5650 留作线索，本批缺同 head 补丁与实测记录。这个状态只覆盖已读查询和目录范围。[主窗定向 Atom](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612082220+TO+202612092220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [cs.RO 目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot 首页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

## 72 小时回看

PrototypeBench v1 于 12 月 8 日 15:52 UTC 提交。作者用 180 次连续交换验证托盘换场机构，另用 135 次实机试验评估 5 个 VLA。配套 MuJoCo 比较另有 675 次多种子试验。视频判定复用同一批 135 次实机 rollout 的录像，是单独的评分维度。[PrototypeBench 摘要](https://arxiv.org/abs/2612.13404) · [PrototypeBench v1 正文](https://arxiv.org/html/2612.13404v1)

Scale2Act v1 于 12 月 8 日 15:21 UTC 提交，正文介绍数据探索和预训练方法。第 4 节已有分项下游数据。总体训练小时数，以及第 5.2、5.4 节的主结果和效率仍留有占位，本期据此只交代方法背景。[Scale2Act 摘要](https://arxiv.org/abs/2612.13357) · [Scale2Act v1 正文](https://arxiv.org/html/2612.13357v1)
