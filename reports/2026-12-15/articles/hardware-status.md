# 硬件与算子｜Hopper 上的块 FP8 矩阵乘改按 M 选内核

12 月 14 日（UTC），vLLM #60464 将 SM90 的块 FP8 矩阵乘分界改为 M＝64。M 不超过 64 时交换 A、B 操作数，更大时用常规内核，遇到未按 4 对齐的行数就补齐激活缩放因子。原来仅按能否整除 4 选择，容易让小而对齐的批次走慢路径。[PR #60464](https://github.com/vllm-project/vllm/pull/60464) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/60464/files?per_page=100)

## 先确认线上是否走 CUTLASS

作者在 H100 NVL 上运行 Qwen3-8B-FP8，以主线 84bcbc6 和重编扩展对照，关闭 DeepGEMM。下表均为输出 token/s，最右列是另测的 DeepGEMM 参照。

| 负载 | 原 CUTLASS | 新 CUTLASS | DeepGEMM |
| --- | ---: | ---: | ---: |
| 对话，并发 16 | 1,202 | 1,816 | 1,887 |
| 对话，并发 64 | 4,160 | 4,863 | 5,745 |
| 长提示，并发 16 | 529 | 667 | 735 |
| 长提示，并发 64 | 634 | 965 | 1,074 |

批量 8 的解码步耗时从 9.30 降至 6.64 毫秒，批量 1 仅从 6.62 到 6.57 毫秒。引擎在可用时已优先选 DeepGEMM，评估前应先采集实际内核和批量分布。

## Vera Rubin 的 28.47 分钟衡量训练用时

NVIDIA 12 月 14 日 17:00 UTC 的文章报告，MLPerf Training v6.1 的 Qwen3.5 397B GRPO 项目在 56 个 Vera Rubin 加速器上使用 NeMo RL 与 TensorRT LLM，约 10 个训练步达到目标精度，计时 28.47 分钟，不含验证时间。策略生成样本的速度会影响训练总时长，在线服务的首字延迟和并发容量仍需另测。[NVIDIA 训练原文](https://developer.nvidia.com/blog/nvidia-tensorrt-llm-delivers-fastest-mlperf-v6-1-rl-training-on-nvidia-vera-rubin/)

vLLM 的 Atlas 950 文章只标到 12 月 14 日，未据此判定精确归窗，也不把其 64 NPU 的 W4A4 结果移给 1214 新模型。[Atlas 原文](https://vllm.ai/blog/2026-12-14-atlas-950-superpod-deepseek-v41-flash) · [数据路径一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-13T22%3A20%3A00Z..2026-12-14T22%3A20%3A00Z&sort=updated) · [数据路径二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-13T22%3A20%3A00Z..2026-12-14T22%3A20%3A00Z&sort=updated)
