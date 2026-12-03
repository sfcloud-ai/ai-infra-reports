# 前沿小模型：Qwen3-30B-A3B Thinking 的 AMD FP8 配方

## 原模型卡和 AMD 权重变体

vLLM #68682 于北京时间 12 月 3 日 18:53 合入。官方 Qwen3-30B-A3B Thinking 卡列 30.5B 总参数和 3.3B 激活。AMD PTPC FP8 是单独 checkpoint，采用静态 per-channel FP8 权重和动态 per-token FP8 激活。配方用 TP1、AITER、shuffle KV 布局与 16-token KV 块。[原始 Qwen 模型卡](https://huggingface.co/Qwen/Qwen3-30B-A3B-Thinking-2507) · [AMD PTPC FP8 模型卡](https://huggingface.co/amd/Qwen3-30B-A3B-Thinking-2507-PTPC-FP8) · [配方补丁](https://api.github.com/repos/vllm-project/vllm/pulls/68682/files?per_page=100)

## 两套 nightly 的测试分开看

作者在 12 月 1 日的 rolling ROCm nightly 上报告 MI325X、MI355X 分别有 4,706,304 和 5,365,760 token 的可分配 KV 容量，并通过启动请求检查。质量实验用较早的 11 月 19 日 nightly，在单 MI325X 上以 5-shot greedy 测 GSM8K 全部 1,319 题，生成上限 2,048 token，strict-match 为 0.925。AMD 模型卡用的是 200 题子集与另一离线条件，分数不能直接横比。[作者启动与质量条件](https://github.com/vllm-project/vllm/pull/68682) · [AMD 模型卡子集口径](https://huggingface.co/amd/Qwen3-30B-A3B-Thinking-2507-PTPC-FP8)

这次实跑支持上述设备与版本组合。BF16 默认、其余列出 SKU、同卡共享和跨模型质量成本排序仍缺对应测量。
