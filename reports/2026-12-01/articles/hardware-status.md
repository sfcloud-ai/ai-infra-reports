# 硬件与算力平台：A100 的 E4M3 KV 容量与 MI300X、MI325X 的单卡 FP8 条件

## A100 容量、单次内核和服务吞吐分开计

11 月 30 日 17:03 合入的 vLLM #70581 为 Inkling 2 增加 Ampere/Ada 可选的 FP8 E4M3FN KV。SM80/86 用软件打包和解包，SM89 有原生路径。DSpark draft KV 仍为 BF16。[原 PR](https://github.com/vllm-project/vllm/pull/70581) · [实现与文档](https://api.github.com/repos/vllm-project/vllm/pulls/70581/files?per_page=100)

| 作者对照 | 原路径 → FP8 KV | 计量范围 |
| --- | --- | --- |
| A100 80 GB 的 262K 配置 | 1,069,021 → 1,691,075 token | 引擎报告的可用 KV 容量。DSpark，最多 32 序列，最多 2,048 批 token |
| A100 NCU 单次发射 | 326.9 → 235.5 μs | `decode_c16_full` 内核 |
| A100 的 DSpark 4K 服务对照 | 263.91 → 258.23 tok/s | 并发 16、无前缀命中，最多 2,048 批 token 的输出吞吐 |

容量变化受批 token 上限和卷积状态 padding 影响。A100、A40 的作者或贡献者实测，和 B200、MI355 的 Buildkite CI 属于不同证据。服务对照的输出吞吐略降，单次内核计时只适用于所列内核与条件。[原始测量与 CI 范围](https://github.com/vllm-project/vllm/pull/70581)

## MI300X 与 MI325X 的单卡 recipe

11 月 30 日 16:00 合入的 #65021 补充 Qwen3.8-27B 的 FP8 recipe。MI300X 与 MI325X 分别以单卡 TP1、FP8 checkpoint 和 FP8 KV 比较 AITER 开关，recipe 指定 ROCM_AITER_FA 与对应 nightly 容器。作者在 1K 至 128K 输入的各测点报告，开启后输出吞吐较关闭时在 MI300X 高 36% 至 131%，在 MI325X 高 44% 至 141%。GSM8K 分数在两张卡的对照中均略低。结果限于该 FP8 配置，H200、Pro5500 和其他精度的数值各需自己的对照。[PR 与测量](https://github.com/vllm-project/vllm/pull/65021) · [recipe 改动](https://api.github.com/repos/vllm-project/vllm/pulls/65021/files?per_page=100)
