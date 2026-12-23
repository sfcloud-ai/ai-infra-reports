# 双臂机器人怎样看清操作，又怎样利用触觉？

北京时间 12 月 24 日 06:20 截稿，过去 24 小时的[定向检索](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612222220+TO+202612232220%5D&sortBy=submittedDate&sortOrder=descending&start=0)没有返回条目。扩大到 72 小时后，[第一页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612202220+TO+202612232220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [第二页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612202220+TO+202612232220%5D&sortBy=submittedDate&sortOrder=descending&start=30) · [第三页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612202220+TO+202612232220%5D&sortBy=submittedDate&sortOrder=descending&start=60)共 62 条，去重仍为 62 条。以下两篇 v1 均在 12 月 22 日 UTC 首投，属于回看。

## PER 把空闲手臂用作观察位

一只手操作时，另一只手腕上的相机可以跟随观察。任务需要两只手时，两臂再共同操作。作者分别报告八项仿真和四项实机任务。复现时可在相同遮挡下记录相机位置变化，并单独检查切回双臂操作时能否完成交接。[PER 首投](https://arxiv.org/abs/2612.37531) · [实验正文](https://arxiv.org/html/2612.37531v1)

## TouchICL 按阶段读取触觉

TouchICL 用无需训练的框架按操作阶段组织触觉上下文。接近、接触和调整时，同样的触觉变化可能对应不同动作。作者列出 49 项仿真和四项实机任务。比较方法时应分别核查真实传感器和模拟触觉下的表现，任务数量不能换算成产线良率。[TouchICL 首投](https://arxiv.org/abs/2612.37035) · [方法与实验](https://arxiv.org/html/2612.37035v1)

## 检索边界

[LeRobot 首页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)中，首页出现时间逆序，第二页已越过主窗下界。[机器人论文目录](https://arxiv.org/list/cs.RO/recent)仍未查全，定向检索的零返回不能代表整个领域。
