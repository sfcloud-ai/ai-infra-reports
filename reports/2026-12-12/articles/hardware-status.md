# 硬件与算力平台｜Ampere 上的 Qwen4Exp NVFP4 KV

## Ampere 的写入路径补齐缩放系数编码

vLLM #73459 允许 Qwen4Exp 的 QSA 路径在 SM80、SM86 使用 **--kv-cache-dtype nvfp4**，仍要求 head_dim=256。写端每 16 个值共用一个 E4M3 缩放系数。在缺少原生转换的设备上，用整数运算完成舍入及编码。合入 head 924e18c 的普通写入和融合预处理调用都把 current_platform.supports_fp8() 传给 NATIVE_E4M3，据此选择原生转换或整数编码。补丁也放开满足条件的 NVFP4 融合预处理。读取仍走 FlashInfer 默认分页稀疏注意力。[PR #73459](https://github.com/vllm-project/vllm/pull/73459) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/73459/files?per_page=100)

## 单 A100 对照的复用边界

PR 作者在较早的 **d7fa47f85e** 上，以一张 A100 PCIe 40 GB（SM80）、TP1、32K 最大长度、0.90 显存利用率和 Avesed 的 Qwen4-35B-A3B W4A16 检查点做对照。下表保留作者口径，数值属于该提交和配置。

| KV 格式 | KV token 容量 | GSM8K 5-shot，1,319 题 | 单流 decode，两次（token/s） | 8K prefill（token/s） |
| --- | ---: | ---: | ---: | ---: |
| BF16 | 339,595 | 0.870 | 137.0 / 137.0 | 11,725 |
| NVFP4 | 713,406 | 0.870 | 136.6 / 136.6 | 12,000 |

作者的 decode 指标为 1,000 除以 TPOT 中位数（毫秒），条件为 1,024 token 随机输入、512 token 输出及并发 1。Prefill 指标为 8,192 除以 TTFT 中位数（秒），取五条随机 8K 提示。约 2.10 倍是该配置的 KV token 容量比。作者在 RTX 3090（SM86）的 d7fa47f85e 上做过 NVFP4 本地选测，五项通过。原件未给该卡服务对照或长上下文任务的精度结论。

## 厂商观察

NVIDIA 技术博客首页可见最近日期为 12 月 10 日，卡片只标日。vLLM 的 Rubin 合著文章同样只见 12 月 10 日的日期。AMD Hyperloom 的提交查询首页还有第二页，release 首屏最新日期早于本期窗口。三处均保留为观察线索。计算与数据通路跨仓查询各读了两页，均还有第三页。[NVIDIA 技术博客](https://developer.nvidia.com/blog/) · [Rubin 原文](https://vllm.ai/blog/2026-12-10-kimi-k31-pro-vera-rubin) · [Hyperloom 提交首页](https://api.github.com/repos/AMD-AGI/Hyperloom/commits?per_page=20&since=2026-12-10T22%3A20%3A00Z&until=2026-12-11T22%3A20%3A00Z) · [Hyperloom 版本首页](https://api.github.com/repos/AMD-AGI/Hyperloom/releases?per_page=15) · [计算首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-10T22%3A20%3A00Z..2026-12-11T22%3A20%3A00Z&sort=updated) · [计算第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-10T22%3A20%3A00Z..2026-12-11T22%3A20%3A00Z&sort=updated) · [数据通路首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-10T22%3A20%3A00Z..2026-12-11T22%3A20%3A00Z&sort=updated) · [数据通路第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-10T22%3A20%3A00Z..2026-12-11T22%3A20%3A00Z&sort=updated)
