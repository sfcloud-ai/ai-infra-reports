# 小模型｜Bolt GGUF 与 Granite Docling 部署核验

## Bolt E4B 的量化路径

SGLang #46874 针对 Q4_K_M GGUF 处理共享 KV、分层配置与对话通道。压缩 embedding 和稠密 BF16 部件各有加载路径。作者将该 PR 的受审 GGUF 改动与 #46663 搭配，在单 B300 PCIe（SM103）上用默认 trtllm_mha 与可断开 prefill graph，200 道 GSM8K 零样本题正确 158 道，温度 0、四 worker、输出上限 1,024 token、关闭 thinking。较早的 H100 TP1 快照报告 147/200；代码快照不同，两项数字分列。[SGLang PR #46874](https://github.com/sgl-project/sglang/pull/46874) · [同 head 补丁](https://api.github.com/repos/sgl-project/sglang/pulls/46874/files?per_page=100) · [Bolt E4B 模型卡](https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-4GB/raw/main/README.md)

## Granite Docling 的文档部署核验

vLLM #72824 为 Granite Docling v2 500M 和 2B 补充文档，router 示例用 500M。两档权重已有公开记录，仓库的 lastModified 为 12 月 4 日。作者在 H100 用 2B 做单页 greedy 对照，启用与关闭 MTP 时输出一致，平均接受长度 3.74/4。500M 则用两页常规与小字号样本检查 DocLang 输出完整度。两个结果分别限定在各自模型与样本，本期未见通用 OCR 质量或跨模型成本对照。[vLLM PR #72824](https://github.com/vllm-project/vllm/pull/72824) · [同 head 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/72824/files?per_page=100) · [500M 仓记录](https://huggingface.co/api/models/ibm-granite/granite-docling-v2-500m) · [500M 模型卡](https://huggingface.co/ibm-granite/granite-docling-v2-500m/raw/main/README.md) · [2B 仓记录](https://huggingface.co/api/models/ibm-granite/granite-docling-v2-2b) · [2B 模型卡](https://huggingface.co/ibm-granite/granite-docling-v2-2b/raw/main/README.md)
