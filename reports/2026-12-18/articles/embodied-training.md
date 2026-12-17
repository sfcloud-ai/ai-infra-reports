# 具身训练｜在线强化学习如何复位，双臂搬运如何估力

## 主窗检索范围

北京时间 12 月 17 日 06:20 至 18 日 06:20，[定向论文检索](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612162220+TO+202612172220%5D&sortBy=submittedDate&sortOrder=descending&start=0)返回零条。扩大到 72 小时后读取 49 条中的 30 条，机器人分类读取 100 条中的 50 条。LeRobot 首页时间顺序不单调，第二页已读到主窗下界之前。未读部分仍可能包含相关进展。[72 小时检索](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612142220+TO+202612172220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [cs.RO 目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot 首页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

以下两篇按 v1 首次提交时间列入 **72 小时回看**，不计入主窗新增事件。

## GigaBrain-R0 把复位纳入在线训练

机器人连续练习时，一次失败可能让下一轮从错误的物体位置开始。GigaBrain-R0 将人工和智能体监督结合到在线强化学习中，把重复练习、复位和异常处理串起来。核算训练成本时，建议同时记录有效练习次数、人工接管次数和复位用时，避免把机械臂等待时间漏掉。作者在 v1 中说将发布训练代码，尚不能由此确认代码已开放或已在工厂量产。[提交记录](https://arxiv.org/abs/2612.26856) · [GigaBrain-R0 原文](https://arxiv.org/html/2612.26856v1)

## 两台 xArm7 如何估计外力

另一组作者在随机化的 MuJoCo 双臂搬运环境中训练 PPO，再迁移到两台 xArm7。系统用动量观测器和神经网络残差估算接触力，在线控制无需专用力矩传感器。实机迁移证明了论文条件下可运行。换用不同负载、接触材料或夹具时，还需单独复测力估计误差和停止条件，实验本身不构成安全认证。[提交记录](https://arxiv.org/abs/2612.27036) · [双臂导纳控制原文](https://arxiv.org/html/2612.27036v1)
