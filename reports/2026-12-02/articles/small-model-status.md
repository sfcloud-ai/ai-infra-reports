# 前沿小模型：Qwen 30.5B 总参数与 3.3B 激活的部署口径

## 目录与固定权重卡说明了什么

已读取 Qwen 官方模型目录和 Qwen3-30B-A3B-Thinking-2507-FP8 的固定版本卡片。该模型列出 30.5B 总参数、3.3B 激活参数。估算常驻权重时使用总参数、实际 FP8 checkpoint 的布局及量化元数据。每 token 激活规模更适合解释专家计算，服务显存还应另计 KV、工作区与图缓冲。[本次读取的 Qwen 权重目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [固定权重卡与适用配置](https://huggingface.co/Qwen/Qwen3-30B-A3B-Thinking-2507-FP8/raw/60d80c83c53c3b611c642dbb8c942b3f90c5948a/README.md)

## 单模型同设备的测量边界

硬件页的 vLLM #69184 使用该固定版本真实权重，在单 GB300、TP1 上对照 batch-invariant Triton MoE 配置。作者另在同一模型上报告使用 5-shot 提示的 GSM8K strict exact match，评估集共 1,319 题，基线 1,203/1,319，配置组 1,205/1,319。这是同模型配置对照。现有材料不足以比较不同小模型的任务质量、量化成本或 SLO。目录与卡片在本页记录为已核的部署状态。[作者同模型吞吐与质量对照](https://github.com/vllm-project/vllm/pull/69184) · [工程配置变更](https://api.github.com/repos/vllm-project/vllm/pulls/69184/files?per_page=100)
