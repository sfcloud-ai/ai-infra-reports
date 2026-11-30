# 制造业具身智能训练：三篇 168 小时回看的抓取、奖励与策略时延

## 168 小时回看的来源

限定 `cs.RO` 与 “robot learning” 或 “robot policy” 的 arXiv 查询，24 小时和 72 小时均返回零条。168 小时查询首屏读取 29 条中的 20 条，本页采用三篇 v1 作者原文。[24 小时](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611292220+TO+202611302220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611272220+TO+202611302220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [168 小时](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202611232220+TO+202611302220%5D&sortBy=submittedDate&sortOrder=descending&start=0)

## FOCUS 在训练中引导抓取关注区域

训练时用掩码生成的偏置引导交叉注意力，再蒸馏到无需该偏置的执行路径。作者在两档实例可区分度的实机杂乱抓取对照中报告平均成功率 67.5%，所列四个基线分别为 40.6%、34.6%、30.7% 和 22.6%。结论限于论文所列实验，包括六自由度灵巧手平台。[FOCUS v1](https://arxiv.org/html/2611.35840v1)

## 反事实奖励需要哪种失败数据

《The Right Kind of Wrong》在包含 250 条人工标注策略 rollout 的保留集上，对照示教失败、策略 rollout、人类视频与 real2sim rollout 四种失败数据来源。作者使用 Robometer 作为可训练奖励模型，另有 Franka Panda 和 Robotiq 实机实验。选择哪类数据的结论应按该奖励模型、保留集与实机任务分别解读。[反事实奖励论文 v1](https://arxiv.org/html/2611.36563v1)

## MoT 减少后半层的融合连接

《Less Fusion, Same Action》在早半层保留融合、裁剪后半层连接。作者在单张 RTX 5090 上用匹配输入和生成设置的 PyTorch eager 对照，将动作块中位时延从 7,344 ms 降至 5,187 ms。这是该策略和部署配置的一组推理时延测量。三篇论文采用不同任务或指标，工厂节拍、长期运行与维护成本还缺对应数据。[MoT 论文 v1](https://arxiv.org/html/2611.37247v1)
