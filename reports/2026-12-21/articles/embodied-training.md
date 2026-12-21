# 双臂控制看频率，灵巧手看每项任务的成功次数

## 本期检索范围

[24 小时查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612192220+TO+202612202220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612172220+TO+202612202220%5D&sortBy=submittedDate&sortOrder=descending&start=0)均返回零篇。[cs.RO 近况](https://arxiv.org/list/cs.RO/recent)用来定位论文。LeRobot 的[第一页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)中，首页出现时间逆序，仍有漏项风险。以下两篇按 v1 首次提交时间都只列入 168 小时回看。

## SwiftWAM · 单卡能多快更新动作

12 月 17 日 18:34:37 UTC 首投。作者在单张 RTX 4090 上运行 0.63B 异步策略，闭环频率 15 至 30 Hz。在 COBOT MAGIC 双臂平台上，三个任务合计 69 次受控试验，各任务成功率介于 60.0% 和 93.3% 之间。闭环频率描述执行时的更新节奏，不能据此反推训练时长或算力成本。[SwiftWAM 提交记录](https://arxiv.org/abs/2612.29342) · [SwiftWAM 正文](https://arxiv.org/html/2612.29342v1)

## WISP · 对齐任务暴露的差距

12 月 17 日 18:31:24 UTC 首投。作者在灵巧手实机上评估六个任务，每项 30 次。其中三项全部成功，但螺丝刀对齐只成功 11 次。若要用于装配，应先复测工具姿态和初始位置变化下的对齐成功率。与 PPO 表现接近的比较限于仿真，不能拿来代替实机对照。两篇都没有验证量产线上的持续运行表现。[WISP 提交记录](https://arxiv.org/abs/2612.29333) · [WISP 正文](https://arxiv.org/html/2612.29333v1)
