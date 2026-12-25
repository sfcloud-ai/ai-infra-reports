# 机械臂到达起始位姿，离完成任务还有多远？

截至北京时间 12 月 26 日 06:20，[24 小时定向检索](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612242220+TO+202612252220%5D&sortBy=submittedDate&sortOrder=descending&start=0)返回零条。扩大到 72 小时后，[第一页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612222220+TO+202612252220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [第二页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612222220+TO+202612252220%5D&sortBy=submittedDate&sortOrder=descending&start=30)共 36 个不同论文编号。下列两篇均在 12 月 24 日 UTC 首投，早于主窗。

## STARS* 先把夹爪带到起点

在实机主板拆解中，系统用 RGB 图像、机器人状态和位姿误差，在一块源板上反复修订文字笔记与代码。冻结这套资料后，系统再尝试把夹爪带到后续技能所需的起始位姿。[STARS* 首投与摘要](https://arxiv.org/abs/2612.40330v1) · [实验正文](https://arxiv.org/html/2612.40330v1)

作者报告源板到位率为 100%，五块未见过的板上为 64.6%。这个分母是接近目标的尝试。即使到达起点，后续接触、施力和取件仍可能失败，不能将到位率用作拆解完成率。

## UR3 记录整个接触任务

另一项研究从一次示范出发，让视觉语言模型辨认物体轴线端点，结合分割掩码和深度构造四个关键点，求出六自由度位姿，再通过配准与导纳控制处理残余误差。作者在真实 UR3 上测试五项接触任务，共完成 50 次试验中的 34 次。[单次示范论文](https://arxiv.org/abs/2612.41192) · [实机结果](https://arxiv.org/html/2612.41192v1)

部署验证时应分别记录接近、首次接触和任务完成，按工件与夹具分组。两项研究的成功判据不同，无法直接排名，也不足以估算产线良率。

[LeRobot 第一页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)中，首屏更新时间出现逆序，第二页已越过主窗下界。[机器人论文目录](https://arxiv.org/list/cs.RO/recent)仍未查全。
