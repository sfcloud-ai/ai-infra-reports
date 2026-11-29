# 制造业具身智能训练：pi0.5 的推理减算与两篇实机论文回看

## pi0.5 的前缀末层只保留需要的 K/V

SGLang #53795 于北京时间 11 月 30 日 00:51 合入。action expert 使用各前缀层的 K/V。末层因此只保留融合 QKV 投影和 RoPE 生成的 K/V，省去末层 attention 输出、输出投影、MLP 和最终 norm。action expert 沿用原路径。[原 PR](https://github.com/sgl-project/sglang/pull/53795) · [推理路径改动](https://api.github.com/repos/sgl-project/sglang/pulls/53795/files?page=1&per_page=100)

作者用一张 RTX 5090，以父提交为基线，对两个 checkpoint 使用八组固定观测、显式噪声和 10 个去噪步骤，报告动作位级一致。单机器人、三摄像头、两段各 30 秒的服务对照中，P50 为 50.1 → 48.9 ms。该数值对应有限闭环验证的推理时延，未测训练任务成功率或工厂部署表现。[实验条件与数据](https://github.com/sgl-project/sglang/pull/53795)

## 168 小时回看：WISER-RL 与 DexEngine

24 小时和 72 小时的指定 arXiv 查询均返回零条。168 小时查询首屏读到 26 条中的 20 条。本页采用其中两篇 v1 完整正文，首发均早于 72 小时回看窗口。[主窗查询](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611282220+TO+202611292220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时查询](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611262220+TO+202611292220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [168 小时查询](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611222220+TO+202611292220%5D&sortBy=submittedDate&sortOrder=descending&start=0)

WISER-RL v1 首发于北京时间 11 月 25 日 17:22。其流程用策略采样动作之间的分歧触发辅助控制，再用 CAER 比较视觉匹配的成功轨迹，对其中冲突的动作窗口降权。表 2 中，SO-101 六自由度机械臂的两项任务在线 PPO 后各成功 20/20。作者仍需人工重置工作区，并在硬件或控制故障时介入。[WISER-RL v1，表 2](https://arxiv.org/html/2611.34043v1)

DexEngine v1 首发于北京时间 11 月 25 日 08:46。流程匹配臂手运动，再在物理仿真中用残差强化学习修正。表 5 使用 RB-Y1 和双 Wuji 2 手。每项任务取一个片段，在用于微调的摆放（L0）和留出摆放（L1）各做五次实机试验。L40S 的 GPU 分钟按片段计，对训练策略的方法只计强化学习训练。实验室的操作结果及这项成本口径都应按原设置解读。[DexEngine v1，表 5 与方法](https://arxiv.org/html/2611.33579v1)
