# 硬件与算力平台：GB300 的 Qwen FP8 MoE 配置对照

## 一张 GB300 的 batch-invariant MoE 配置

vLLM #69184 于北京时间 12 月 1 日 23:36 合入。改动在 batch-invariant Triton fused MoE 配置表中增补一项，面向 Blackwell 型号族、FP8 权重和激活、128×128 量化块及对应的模型形状。固定的 Qwen3-30B-A3B-Thinking-2507-FP8 模型卡给出 30.5B 总参数、3.3B 激活参数。[原 PR 与测试](https://github.com/vllm-project/vllm/pull/69184) · [配置表补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69184/files?per_page=100) · [固定模型卡](https://huggingface.co/Qwen/Qwen3-30B-A3B-Thinking-2507-FP8/raw/60d80c83c53c3b611c642dbb8c942b3f90c5948a/README.md)

![一张 GB300、TP1、32 并发的作者对照。解码输出吞吐 2,973 到 4,019 tok/s。预填充总吞吐 54,840 到 76,103 tok/s。两个场景的吞吐口径不同。](assets/gb300-moe-throughput.png)

作者在单张 GB300（SM 10.3）上使用真实权重、TP1、32 并发，关闭前缀缓存。两组使用基于 `c32251b5` 的同一 wheel，配置组替换为 `160bb24e` 的配置。下表为两次启动顺序的记录，均按基线到调优列出。正式合入 head 是 `7f852ce9`，表格对应作者的配置试验提交。[作者原始实验配置及对照结果](https://github.com/vllm-project/vllm/pull/69184)

| 场景及输入/输出长度 | 吞吐口径 | 基线先启动 | 调优先启动 |
| --- | --- | ---: | ---: |
| 解码 128/512 | 输出 tok/s | 2,973 → 4,019 | 3,004 → 4,028 |
| 预填充 4,096/1 | 输入与输出总 tok/s | 54,840 → 76,103 | 54,847 → 76,126 |

## H200 源与检索范围

H200 上已有另一组作者实验，测试 GLM-5.3-Flash 加 DFlash2 的草稿 KV 环。其 P/D 各用四张 H200，它回答的是草稿内存占用与特定负载下的输出吞吐。H200 官网规格用于核对产品，服务性能以对应实验为准。当前没有同模型同配置跨 GB300、H200、H100 或 Pro5500 的性能对照。[H200 草稿环 A/B](https://github.com/sgl-project/sglang/pull/48842) · [NVIDIA H200 规格](https://www.nvidia.com/en-us/data-center/h200/)

NVIDIA 官方技术博客只读首页。卡片分属不同栏目，整体没有按日期倒序排列。12 月 1 日的日期卡只有日粒度且无时区，原 HTML 还有下一页。标题用于后续定位正文，本期硬件新闻仍据已核对的合入与补丁。[NVIDIA 技术博客首页](https://developer.nvidia.com/blog/)
