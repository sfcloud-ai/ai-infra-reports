# Muse Glimmer 30B 单卡跑出两个速度，怎么读？

vLLM #76086 调整 Muse Glimmer 1.5 30B 的图回放和算子实现。新路径复用现有可分段执行的图，融合 Q/K 归一化、查询缩放和旋转位置编码；相邻 RMS 归一化与残差加法合并时，仍保留 DFlash2 所需的中间状态。[第二页合入记录](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [PR #76086](https://github.com/vllm-project/vllm/pull/76086) · [文件变动](https://api.github.com/repos/vllm-project/vllm/pulls/76086/files?per_page=100) · [技术文章](https://vllm.ai/blog/2026-12-21-muse-glimmer-1-5)

## 单用户看解码，全批看墙钟

作者原始测试用提交 54c8631363，单张 GB300、TP1、NVFP4、配套 DFlash2 助手，按批大小动态选择草稿数。每轮提示数取 8 和并发数三倍中的较大值。单用户采用 31 组配对乱序测试，每轮 8 条提示。128 并发只测三次，每轮 384 条提示。两项指标分别取中位数。

| 场景 | 计时方式 | 作者结果 |
| --- | --- | --- |
| 单用户 | 排除首词元后，取平均每词元耗时的倒数 | 804.3 词元/秒 |
| 128 并发 | 全部输出词元除以含预填充和排空的总墙钟时间 | 主线 8,500，改后 9,919 词元/秒 |

作者报告 128 并发吞吐增约 16.7%。启动样本的缓存状态不同，不能据此估算相同冷缓存下的启动收益。MI355X 的基线未能加载检查点，DGX Spark 只测到 64 并发，均不能套用 GB300 的增幅。

## 先按总参筛选，再量驻留

30B 位于本栏 30–80B 档的下沿。作为口径对照，[Qwen4 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md)区分主体 35B 和每次激活 3B。核算显存还要计入实际加载的助手、图和缓存。测试多实例时应逐个启动，记录峰值与互相干扰，不能从单卡吞吐推断共享效果。

[Qwen](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)按各自目录核查，卡片更新时间不作为首次发布证据。ModelScope 列表需 PUT，本次仅用 GET，社交公告未核。
