# 制造业具身智能训练：72 小时回看的关系控制与精密装配

## 实际检索范围

北京时间 12 月 2 日 06:20 至 12 月 3 日 06:20，已存 arXiv Atom 查询返回零项。72 小时回看同类查询返回 22 项中的首屏 20 项，本次读了其中两篇作者 v1，另外两行尚未取到。这个状态只描述这条检索的范围。[24 小时查询](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202612012220+TO+202612022220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时首屏](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611292220+TO+202612022220%5D&sortBy=submittedDate&sortOrder=descending&start=0)

## Relate2Act 给动作策略提供关系进度

作者 v1 在北京时间 12 月 2 日 02:58 提交，属 72 小时回看。关系编码器估计任务指令指定的对象关系是否成立，并把状态送给动作解码器，帮助策略跟踪任务进展。RoboCasa-Relations 全任务成功率为 78.9%，3D Diffuser Actor（3DDA）为 46.0%。论文另列十项真实操控任务，成功率为 81.0% 对 70.0%，应与模拟评估分别看待。[作者 v1 的训练机制、对照和实机协议](https://arxiv.org/html/2612.02433v1)

## RoboBuilder 测毫米级装配定位

作者 v1 在北京时间 11 月 30 日 22:58 提交，属 72 小时回看。RoboBuilder-Short 在仿真的 Franka Panda 装配任务中衡量零件位置。直接使用语言目标时，GPT-6 Astra 在 1 mm 阈值下的位置成功率为 1.8%。论文另用两件 3D 打印装配做定性实机研究，不能把模拟成功率当成实机指标。[作者 v1 的短程量化对照和实机研究](https://arxiv.org/html/2611.41336v1)

迁移到工厂时，应分别记录对象关系是否完成、定位误差、工件公差以及失败恢复。本期两篇原文尚无产线验证。
