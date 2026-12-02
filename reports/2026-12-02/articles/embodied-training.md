# 制造业具身智能训练：LeRobot 把离线奖励写入逐帧数据

## 从评分器到可追溯的逐帧产物

LeRobot #4554 于北京时间 12 月 2 日 01:51 合入。此前各奖励模型各自维护评分脚本及进度文件。新流程用 `score_dataset(dataset, scorer)` 接收评分器的输出，按名称写入 `scores/<name>.parquet`。评分层负责采样、推理和信号语义，数据层负责按 episode 持久化、恢复和合并。[原 PR 与接口说明](https://github.com/huggingface/lerobot/pull/4554) · [已合入补丁](https://api.github.com/repos/huggingface/lerobot/pulls/4554/files?per_page=100)

每条分数通过 `episode_index` 和 `frame_index` 回连原始帧，一集内帧索引递增，没有分数行表示该帧未被评分，允许 NaN 的信号可以显式记录未能评分。同名文件按 episode 存为独立 row group，恢复和最终合并可逐集处理。原始数据保留，RA-BC 和可视化可选择指定文件及信号列。RA-BC 仅接收标记为 `greater_is_better=True` 的信号。文档列出 RoboMeter、SARM、TOPReward 适配，旧进度文件需要转换。[持久化、评分适配与消费接口](https://api.github.com/repos/huggingface/lerobot/pulls/4554/files?per_page=100)

工厂训练流水线可据此追踪帧级质量信号，并验证筛选或重加权前后的结果。本期证据是代码、测试与说明，尚没有同任务的机器人成功率、产线通量或实机泛化对照。

## 官方代码、发布与论文覆盖

已查 LeRobot 的 closed PR 与 GR00T 的官方发布列表。读到的 GR00T 列表没有主窗内发布。arXiv Atom 请求返回 HTTP 403，论文检索未完成。[LeRobot 已关闭 PR 列表](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&page=1&per_page=30&sort=updated&state=closed) · [GR00T 发布列表](https://api.github.com/repos/NVIDIA/Isaac-GR00T/releases?per_page=20) · [请求返回 403 的 arXiv Atom 入口](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611302220+TO+202612012220%5D&sortBy=submittedDate&sortOrder=descending&start=0)
