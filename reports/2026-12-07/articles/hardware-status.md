# 硬件与算力平台｜单 H200 的 Qwen4 低并发 GEMM

## 小行数 GEMM 的选择

vLLM #72187 于北京时间 12 月 6 日 19:26 合入。针对 Qwen4-35B-A3B TP1 的 SM90 形状加入 52 个 BF16 skinny GEMM 配置，覆盖 MTP3 校验和草稿步骤的小行数，最大 M=16。没有测得收益的形状继续走 cuBLAS，部分 shared expert 形状还需避免与 routed expert 争用 SM。[原 PR、适用形状及实验表](https://github.com/vllm-project/vllm/pull/72187) · [配置和内核测试补丁](https://api.github.com/repos/vllm-project/vllm/pulls/72187/files?per_page=100)

## 两次交错运行的 chunk 间隔

单 H200、Qwen4-35B-A3B-FP8、TP1、NVFP4 KV、MTP3，使用 SPEED-Bench 的 8K 输入和 256 输出。每臂两次交错运行。表中的中位 ITL 指流式返回 chunk 之间的间隔，约一个 MTP 解码步。BF16 指这里的 GEMM，权重为 FP8，缓存为 NVFP4。[作者基线与 ITL 定义](https://github.com/vllm-project/vllm/pull/72187) · [模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8/raw/main/README.md)

| 并发 | 主线两次中位间隔 | PR 两次中位间隔 |
| --- | --- | --- |
| 1 | 6.20 / 6.20 ms | 5.46 / 5.46 ms |
| 2 | 6.80 / 6.80 ms | 6.42 / 6.42 ms |
| 4 | 7.99 / 8.01 ms | 7.93 / 7.96 ms |

![单 H200 作者对照。Qwen4-35B-A3B-FP8、TP1、NVFP4 KV、MTP3。每臂两次，8K 输入、256 输出。并发 1 和 2 的流式 chunk 间隔中位数分别从 6.20 到 5.46 ms、6.80 到 6.42 ms。](assets/h200-chunk-interval.png)

形状命中和较高并发下的回退决定适用范围。文中数字来自作者试验，特定测试提交的 H200 测试和合入 head 分开；尚不足以给其他 SM90 SKU 或更高并发定量。[受测范围与 H200 测试提交](https://github.com/vllm-project/vllm/pull/72187)

## 72 小时背景｜NVIDIA 的 TFU

NVIDIA 文章发布于 12 月 4 日 16:00 UTC，早于本期主窗。TFU 用 DCGM 的 Tensor Core 活跃度和 SM 频率估算，按参考频率归一化，并借 workload labels 归因到工作负载。它补足算力利用率观测，服务时延仍要单独测。[厂商 TFU 方法](https://developer.nvidia.com/blog/measure-gpu-compute-efficiency-at-scale-with-nvidia-tensor-flop-utilization/) · [官方技术博客索引](https://developer.nvidia.com/blog/)
