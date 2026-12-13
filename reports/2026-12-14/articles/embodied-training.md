# 制造业具身智能训练｜线缆抓取识别与跨本体实机验证

## 本期检索范围

主窗和 72 小时两次定向 Atom 查询均返回零，范围限所用关键词。cs.RO 展示页读到 94 条中的前 50 条。LeRobot 前两页未检出窗内合入，首页非严格倒序，第二页越过下界且仍有后页。本节两篇论文均在 168 小时回看范围内。[主窗定向 Atom](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612122220+TO+202612132220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时定向 Atom](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612102220+TO+202612132220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [cs.RO 展示页](https://arxiv.org/list/cs.RO/recent) · [LeRobot 首页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

## Tangled Wires 的三层验证

v1 提交于 12 月 10 日 15:12:47 UTC。识别模型训练数据来自模拟器。作者用真实图像试了 50 例，全部识别到可抓部位，35 例选中作者所定义的最佳线，46 例识别出正确姿态。双机器人之间的传递、插接和挂钩另作物理演示，作者记录了传递和挂钩失败。图像识别率和装配成功率按各自测法记录。[线缆论文提交](https://arxiv.org/abs/2612.16904) · [线缆论文 v1 正文](https://arxiv.org/html/2612.16904v1)

## MIRACLE 从点质量仿真迁移到 Franka

v1 提交于 12 月 10 日 15:35:20 UTC。作者在校准过的点质量模拟器训练策略，再零样本迁移到 Franka。600 次实机试验覆盖无接触到达与物体交互，前者迁移较稳，后者中部分仿真得分为 1.00 的检查点实机得分为 0.00–0.70。作者用测得的重置和动作做仿真回放，指出物体朝向和接触差异是可能原因。量产节拍、连续运行和可恢复性仍需对应实验。[MIRACLE 提交](https://arxiv.org/abs/2612.16936) · [MIRACLE v1 正文](https://arxiv.org/html/2612.16936v1)
