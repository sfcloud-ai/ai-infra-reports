# 前沿小模型：RTX 5090 的 DeepSeek V2 Lite FP8 调优

## 固定形状的内核配置

vLLM #66621 于北京时间 12 月 2 日 19:21 合入，为 RTX 5090 增补 E=64、N=1408 的 FP8 W8A8 Triton MoE 调优表，M=1 沿用默认配置。DeepSeek 官方 Coder V2 Lite Instruct 权重卡列出 16B 总参数、2.4B 激活。作者对照使用的是 nm-testing 动态 FP8 变体。[原 PR 与实验](https://github.com/vllm-project/vllm/pull/66621) · [配置表补丁](https://api.github.com/repos/vllm-project/vllm/pulls/66621/files?per_page=100) · [DeepSeek 官方固定权重卡](https://huggingface.co/deepseek-ai/DeepSeek-Coder-V2-Lite-Instruct/raw/e434a23f91ba5b4923cf6c9d9a238eb4a08e3a11/README.md)

## 微基准缩短，端到端变化有限

作者在 RTX 5090、TP1、Triton 3.8 上记录 M=1536 的算子时长由约 829 降至 700 微秒。另一组端到端延迟实验用 CUDA Graph，预热 2 次、测量 6 次并取中位数。解码批量为 1、16、64，均为 512 输入、128 输出 token，另测短输出的预填充。作者报告端到端差异在 ±1.1% 内，部分行使用原始调优输出，其与提交配置的差异在 M=1。[作者的内核、服务及配置差异表](https://github.com/vllm-project/vllm/pull/66621)

该合入改变的是推理配置，现有数据尚不足以支持通用服务提速、质量改善或跨模型质量成本排序。复测应固定同一权重、后端和负载后再比较延迟与常驻显存。
