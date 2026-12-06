# 制造业具身智能训练｜主窗巡检与 Apexio 定向回看

## 主窗检索范围

北京时间 12 月 5 日 06:20 至 12 月 6 日 06:20，机器人操作、机器人学习与 VLA 的主窗 Atom 定向查询返回 0 条。LeRobot 的 closed PR 已读两页，第二页越过下界，所读范围无窗内合入。72 小时只定向读取 Apexio 的项目、后训练和权重卡，技术报告 PDF 尚未取得正文，整个回看范围仍有缺口。[主窗 Atom 查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612042220+TO+202612052220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [LeRobot 第一页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&page=1&per_page=40&sort=updated&state=closed) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=40&sort=updated&state=closed) · [Apexio 项目索引](https://api.github.com/repos/Tencent-Hunyuan/Hy-Embodied-Apexio-1.0/readme)

## 72 小时回看｜从示范到换具身训练

作者公告只标 12 月 3 日这一天。权重卡的 `lastModified` 为 12 月 3 日 07:26:24 UTC，作为卡片修改记录单列。PerAction 感知、动作与后果预测常驻，事件触发快慢认知模块，反射层处理实时控制。作者的后训练流程把示范转为 LeRobot v3，按新设备的传感器、坐标和动作约定映射到 100-D 全身槽位，随后统计归一化、生成初始化 checkpoint，再核对动作映射与安全停机。参考设备包含 AgiBot G2。[作者 README 与参考设备](https://raw.githubusercontent.com/Tencent-Hunyuan/Hy-Embodied-Apexio-1.0/main/README.md) · [数据映射与后训练文档](https://raw.githubusercontent.com/Tencent-Hunyuan/Hy-Embodied-Apexio-1.0/main/docs/agent/post_train.md) · [权重卡](https://huggingface.co/tencent/Hy-Embodied-Apexio-1.0-m-hy05)

在每次需完成四轮的连续实机任务中，作者报告成功率 95%，Harness VLA 为 80%。相对每 5 秒轮询，Cognition-Sys2 每分钟输入 token 少约 74%。在 30 分钟运行中，两边分别为 3/3 与 1/3。独立实机双臂技能实验为 83.3%，比 π0.5 高 16.6 个百分点。RoboTwin 2.0 的 50 项双臂仿真任务按 clean-only 协议评估，平均 79.4%，作者列示的 m 规格四步 action 延迟为 28.1 ms，完整闭环延迟另列为 34.9 ms。实机复用前需验证本地传感、动作规格、示范覆盖和停机条件，产线节拍与合格率需要另测。[作者实机、仿真及型号时延](https://raw.githubusercontent.com/Tencent-Hunyuan/Hy-Embodied-Apexio-1.0/main/README.md)
