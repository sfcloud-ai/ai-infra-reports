# 前沿小模型｜Qwen3.5-0.8B 的 GDN 单跑与混批一致性

## 把 prefill 切分固定到 GDN 的计算边界

vLLM #69488 在启用 VLLM_BATCH_INVARIANT=1 时调整 Qwen GDN 的计算与分块。中间 prefill 分块沿 64 token 对齐，最后一块至少保留两个 token。PR 以作者当前 head 的 Qwen3.5-0.8B 和 Qwen3.6-35B-A3B-FP8 分别报告 18 个测试通过、1 个跳过，覆盖单请求与混批、needle 测试及不规则分块预填充，并对全注意力层测试 FlashAttention 和 TritonAttention。跳过项是 GDN 的 decode 与 prefill logprob 对照。[PR #69488](https://github.com/vllm-project/vllm/pull/69488) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69488/files?per_page=100)

PR 的 Qwen3.6-35B-A3B-FP8 对照中，打开批一致后输出吞吐由 2,225 降至 1,490 token/s，约降 33%。作者将其中约 7 个百分点归于 GDN 层，64-token 对齐的额外影响未测出。启用时 max_num_batched_tokens 至少为 64 + max_num_seqs。

抢占恢复、KV connector load 只留一个 token 的情形未覆盖。适用范围限 Qwen GDN 的 CUDA 路径；推测解码和 ReplaySSM 在该批一致配置下仍有 guard。显存测量可把循环状态与全注意力的 KV 单列。这里核实的是混批结果一致性，原模型权重与 H20 加速表分别见官方卡片和硬件页。[Qwen 模型目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen4 BF16 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [Qwen4 FP8 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8/raw/96ea0a8503cae69ab63ba4710bce595e50d2998e/README.md) · [H20 调参表](/ai-infra-reports/2026-12-14/hardware-status/)
