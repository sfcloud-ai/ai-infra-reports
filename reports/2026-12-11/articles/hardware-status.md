# 硬件与算力平台｜GB300 的词表分片与 H200 的专家计算

## 让一个子组分担词表权重读取

在启用 `--enable-dp-lm-head` 的 DP attention 解码中，每个 rank 都读一遍完整的 BF16 输出头，单步的显存读量可能很大。12 月 10 日（UTC）合入的 SGLang #55025 增加 `--lm-head-vp-size`，默认值 1，关闭分片。DeepSeek-V4 的相邻 rank 可分担词表。VP 必须整除 TP，且 VP 与 attention TP × CP 中的一方必须能整除另一方。组内跨注意力副本时，先汇集隐藏向量，各自做局部投影，再用 all-to-all 把完整词表的 logits 送回各请求所在 rank。组内只有一个副本时，只需汇集词表分片。[PR #55025](https://github.com/sgl-project/sglang/pull/55025) · [代码与补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55025/files?per_page=100)

DeepSeek-V4.1-Flash 在 GB300 NVL72、DEP32、VP8 下的分量测量中，每张卡每步读取的头部权重从 1,324 MB 减到 165.5 MB，LM head 约从 220 降至 45 µs。对 8 个 rank、BF16 的 48×5,120 隐藏向量，all-gather 由 NCCL 的 42.3 µs 降到 NVLink push 的 8.8 µs。拓扑、组播或交换槽容量不满足条件时走 NCCL。另一次四卡正确性采样中，DEP4 的关闭分片组尚在预热，作者未作该组吞吐比较。

## 单层 GDN 验证核

同日合入的 SGLang #55046 给 ReplaySSM 增加默认关闭的 tcgen05 验证核。TMA 传入每个 value head 的 BF16 检查点，窗口乘积留在 TMEM。适用范围为 SM100、SM103 和匹配的环形布局，批量不超过 8 或使用 FP32、INT8 检查点时仍走 Triton。[PR #55046](https://github.com/sgl-project/sglang/pull/55046) · [代码与补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55046/files?per_page=100)

GB300 上的 Qwen3.8-Flash-Next 测试使用 48 个 value heads、每请求 4 个草稿 token，批量 64。CUDA graph 内轮换冷输入，当 write_pos 在 0 到 12 之间均匀取值时，单层调用由 Triton 的 43.9 µs 降到 26.3 µs，新核在满环时为 28.3 µs。新路径还处理 BF16 低位，数值按容差核验。提交 590afe1 的文本 KL p99 未通过 0.374 门槛，两次重启的 main 对照同样未通过。单层时间不能换算成在线吞吐。

## H200 上并发度会改变选择

vLLM #72928 同日合入。Humming 把未加权的第二次矩阵乘输出交给 Ergo 做逐专家归一化，再按路由重排聚合。在 Hopper 上，Ergo 默认自动选择 Humming 和分块 FP8 激活，启用 MoE LoRA 时仍用 Marlin。下面是作者同主机、同脚本、8×H200、TP8 开启 EP 的输出吞吐，单位为 token/s。[PR #72928](https://github.com/vllm-project/vllm/pull/72928) · [代码与补丁](https://api.github.com/repos/vllm-project/vllm/pulls/72928/files?per_page=100)

| 并发请求 | Marlin，模拟 MXFP8 | Humming，分块 FP8 |
| --- | ---: | ---: |
| 1 | 88.2 | 80.9 |
| 32 | 1,010.5 | 1,263.6 |
| 128 | 2,001.2 | 2,866.5 |

表中主线为 53bbcf18ab，Humming 为变基前的 d62f9b200d。合入版本对应 b8b771d37c，PR 另列复测。并发 1 时原路径更快，评估交互服务应按实际并发复测首字延迟和逐 token 延迟。平台目录及跨仓样本的硬件条件各异。[NVIDIA 技术目录](https://developer.nvidia.com/blog/) · [vLLM 的 Kimi Rubin 文章](https://vllm.ai/blog/2026-12-09-kimi-k31-pro-vera-rubin)
