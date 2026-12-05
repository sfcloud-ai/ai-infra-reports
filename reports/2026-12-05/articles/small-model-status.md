# 前沿小模型｜Gemma 4 E4B 草稿层在构造时绑定 KV

vLLM #71205 于北京时间 01:05 合入。原实现先建草稿模型，再改 Attention 层的共享目标字段，注意力实现自身可能仍保留构造时的空值，也跳过了目标校验。现在每个 MTP 草稿层在构造时选定最后一个持有 KV 的同类目标层，传给 Attention 执行校验。模型载入后再复制 KV 尺度。目标模型缺对应注意力类型会显式失败。[原 PR、机制与测试计划](https://github.com/vllm-project/vllm/pull/71205) · [构造与尺度补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71205/files?per_page=100)

作者使用单 H200、Gemma 4 E4B Instruct 和配套 assistant，与主线 5fafe9cda8 对比。BF16 KV 下，MT-Bench、HumanEval、GSM8K 的接受长度分别与基线相同。FP8 KV 用 50 个 GSM8K prompt、greedy、最多 512 个生成 token。两边同时启动且 `max_num_seqs=1` 时，50 个逐项输出均相同；基线单独跨运行只有 19/50 相同。评估应同时保留草稿映射、后端实际目标名和跨运行对照，50/50 的单组结果无法估计普遍输出稳定性或速度收益。[单 H200 原表和两种复跑条件](https://github.com/vllm-project/vllm/pull/71205)
