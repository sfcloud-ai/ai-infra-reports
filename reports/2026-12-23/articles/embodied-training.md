# 评测清单有录像，为什么磁盘上找不到？

RoboWild 的控制频率可以是 5.0 Hz，也可以是 2.5 Hz。此前，评测结果 eval_info.json 已经列出了视频文件，写入时却因 PyAV 不接受浮点帧率而失败。LeRobot #5786 在写入前将帧率转成有理数，既让编码器接受参数，也保留了半帧的精度。[PR #5786](https://github.com/huggingface/lerobot/pull/5786) · [合入补丁](https://api.github.com/repos/huggingface/lerobot/pulls/5786/files?per_page=100)

## 录像与训练分别验收

复查时可从清单逐个打开文件，再将帧数除以实际控制频率，核对回放时长。录像可读只证明记录链路工作正常。

另一个常见故障发生得更早。Praxis 导入时，一些旧版 PyTorch 无法识别新版 Inductor 选项。#5793 在这种情况下改用不带该选项的动态编译。导入测试通过后，仍需在目标设备上跑训练步并核对梯度。[PR #5793](https://github.com/huggingface/lerobot/pull/5793) · [合入补丁](https://api.github.com/repos/huggingface/lerobot/pulls/5793/files?per_page=100)

## 72 小时回看

PARIS 作者报告，关闭教师辅助后合计成功 247/250 次。四类实机任务占 197/200，另外 50/50 来自仿真插销。评估实际工位应单看实机任务的失败模式，不能用混合结果估算量产良率。[PARIS 首投](https://arxiv.org/abs/2612.34830) · [实验正文](https://arxiv.org/html/2612.34830v1)

AALS-1T 将一次遥操作示范拆成技能，再逐项练习。桌面旋转实验使用 Isaac Sim 中的 G1，迁移到实物后的接触误差仍需测量。[AALS-1T 首投](https://arxiv.org/abs/2612.35284) · [方法与实验](https://arxiv.org/html/2612.35284v1)

两篇 v1 均在 12 月 21 日 UTC 提交，早于主窗。[24 小时定向检索](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612212220+TO+202612222220%5D&sortBy=submittedDate&sortOrder=descending&start=0)返回零条，[72 小时第一页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612192220+TO+202612222220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [第二页](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612192220+TO+202612222220%5D&sortBy=submittedDate&sortOrder=descending&start=30)共 41 条。[机器人目录](https://arxiv.org/list/cs.RO/recent)只读前 50/196 条，LeRobot 首屏还出现时间逆序，不能据此判断整个领域没有新论文。
