# 前沿小模型：Jev-Tiny 完成 140 次判别，哪些结果还要复查？

如果用一段或两段音频判断哪个选项更合适，先要分清服务是否返回了答案，以及首选是否和参考实现一致。12 月 24 日 UTC，vLLM 合入 [#77316](https://github.com/vllm-project/vllm/pull/77316)（`746517e`），通过 `/v1/systemone` 接入判别。Tiny 在 140 个非流式请求中全部作答，其中两次首选与参考实现不同。138/140 只说明两种实现给出相同首选的次数。作者另按任务报告 choice、noul 的准确率和 score 的平均绝对误差。另一次质量测试使用 MINDS-14 美式英语训练集 563 条，Tiny 的准确率为 vLLM 0.7318、HF 0.7371。

## 0.8B 只描述语言骨干

Tiny 另有分块因果音频编码器。Qwen3.5-0.8B 是稠密语言骨干，全模型的总参数和激活规模不能用这个数字代替。模型按问题读取 `decide` 位置，从 75 行分类器中选择对应的 `choice`、`noul` 或 `score` 判别头所需的行。参考模型卡提供流式接口，此次合入只接受完整音频。

## 单卡先测什么

作者的平台有两张 H100 80 GB。一致性测试中 Tiny 用其中一张、TP1，基款用 TP2，音频塔在张量并行下复制。最长序列为 8192，最大序列数 64，参照为单卡 BF16 实现。

[#77316 的速度测试](https://api.github.com/repos/vllm-project/vllm/pulls/77316)采用构建 `3c944dca58`，Tiny 单卡、TP1。每次回放 140 个非流式请求，共 823 秒音频，vLLM 关闭多模态处理器缓存并预热一轮后，闭环并发 1 的三次吞吐为每秒 38.683、39.113、38.709 个请求，延迟中位数为 25.652、25.671、25.815 毫秒。HF 单卡串行分别为每秒 8.008、8.030、8.053 个请求和 124.178、119.757、121.167 毫秒。vLLM 与 HF 分别用 Python 3.14.10 和 3.12.3，HF 未装可选的 FLA 和 causal-conv1d。这组差异只适用于该回放，不能推断线上表现。

应先回看两次分歧，再按单段和双段分别测预处理、服务时延、显存峰值与误报。现有结果无法据此给出质量或成本排名。

模型卡标为 CC BY-NC-SA 4.0，商业落地前需另核授权。另查 SmolLM3、Microsoft 与 Qwen 列表或卡片。Gemma 文档入口重定向后，补查了 Google 模型列表及 E4B 卡片。

[接入实现](https://api.github.com/repos/vllm-project/vllm/pulls/77316/files?per_page=100) · [Tiny 模型卡](https://huggingface.co/FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny/raw/main/README.md) · [Tiny 配置](https://huggingface.co/FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny/raw/main/config.json)
