# 硬件与算力平台：Inkling 2 在 Rubin 选择 SM107 MoE 内核

11 月 28 日 18:46 合入的 vLLM #70185 调整 Inkling 2 的专家 GEMM 初始化。计算能力为 10.7 时，按 SM107 选择 FlashInfer 模块和 NVFP4、MXFP8 内核表。Blackwell 保留原来的分支。这样避免 Rubin 启动时查找 Blackwell 库或选择不到对应内核。[原 PR](https://github.com/vllm-project/vllm/pull/70185) · [内核分派与文档](https://api.github.com/repos/vllm-project/vllm/pulls/70185/files?page=1&per_page=100)

作者使用 Rubin、FlashInfer 0.7.4，并同时应用 #69666 的 attention reinterpret 修复。报告中，77 个 MoE 和 13 个模型测试通过，另有 252 个覆盖内核可用性、布局、形状与工作区的兼容检查。PR 没给出与 Blackwell 的端到端速度对照。[作者验证](https://github.com/vllm-project/vllm/pull/70185)

## 本期其他平台的测量口径

MI350X 的结果对应 UMBP 缓存恢复，MI355X 的结果对应小批 MoE 解码。B300 的 DeepSeek 测量是指定长前缀服务请求的首 token 时延，B200 数据来自另一次 top-k 单核实验。各平台和负载分别见服务与架构页，本期没有对应的 H100、H200 或 Pro5500 数据可供外推。[MI350X 恢复](https://github.com/vllm-project/vllm/pull/68646) · [MI355X 解码](https://github.com/sgl-project/sglang/pull/41871) · [B300 与 B200 对照](https://github.com/vllm-project/vllm/pull/66352)
