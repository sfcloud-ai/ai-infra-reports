# Qwen4 单卡验证提速，换一批请求还能复现吗？

SGLang #57301 调整 SM120 上 Gated DeltaNet 的目标验证内核。此前默认按 32 分块，作者观察到寄存器溢出和较低占用率。新实现对适用的输入选用更小的 8 或 16 分块，减少推测解码验证环节的等待。[PR #57301](https://github.com/sgl-project/sglang/pull/57301) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/57301/files?per_page=100)

## 同卡两轮交错对照

作者在 RTX PRO 5000 Blackwell 上运行 Qwen4-35B-A3B-FP8，TP1、NEXTN，表列平均接受长度为 2.40。两轮交错测试对比的是整个 PR。除了调整分块，启用 radix 前缀缓存时，还将跟踪快照与接受状态的提交合为单遍。下表是两项改动合用的整机输出吞吐，无法单独归因于分块。

| 并发 | 原版（词元/秒） | 改后（词元/秒） | 作者报告增幅 |
| --- | ---: | ---: | ---: |
| 1 | 185.92 | 190.61 | 2.53% |
| 16 | 1,146.75 | 1,186.80 | 3.49% |

内核微测仅覆盖一次调用。线上请求的接受长度、批大小和上下文都会变化，应保留真实提示分布，分别量首字延迟、每步接受数和整机吞吐。

## 一次激活多少，和要装下多少

[Qwen4 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [FP8 版本](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8/raw/96ea0a8503cae69ab63ba4710bce595e50d2998e/README.md)列出主体 35B、每次激活 3B，另列 20B 的 n-gram 嵌入和 2B 的多词元预测模块。按主体总参归入 30–80B 档，不能按 3B 估常驻量。先逐项确认加载精度及放置位置，再量权重、图和 KV 的峰值。单卡结果也不能证明多实例间能共享权重。

[Qwen](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)各查一页模型目录。ModelScope 列表需要 PUT，本期只做 GET，社交渠道未核。目录更新时间不作为新模型首发证据。
