# 硬件与算力平台｜VR200 与 GB300 回迁配额，H20 补齐 MoE 调参表

## 逐层回迁的 CTA 配额依设备和负载而定

SGLang #51062 增加 SGLANG_HICACHE_LOAD_BLOCK_QUOTA，默认未设置。它作用于 layer_first 或 page_first 的 MHA 主机池逐层加载，备份路径沿用原配额。作者在较早 main ba9c86bb7ee 对照，用 Qwen3.8-Flash-Next 的 FP8 全注意力 KV、TP1、12 层、64 token 页和 page_first 主机池，固定同 NUMA。下表为一次加载全部 12 层的时间。并行负载是同卡的类 decode BF16 矩阵乘图。[PR #51062](https://github.com/sgl-project/sglang/pull/51062) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/51062/files?per_page=100)

| 384 页回迁 | 默认 → 新配额 | 单独回迁 | 与类 decode 负载并行 |
| --- | --- | ---: | ---: |
| VR200，同 NUMA | 4 → 16 CTA | 1,283 → 866 µs | 2,598 → 884 µs |
| GB300，同 NUMA | 默认 → 8 CTA | 1,530 → 1,514 µs | 2,377 → 1,523 µs |

VR200 主机内存跨 NUMA 时，384 页约 39 GB/s，默认 7,787 µs 与配额 8 的 7,780 µs 接近。较高配额会占用并行计算资源，例如 GB300 配额 32 在 384 页时使类 decode 图增加约 529 µs。上述数据来自作者微测，服务吞吐与尾延迟仍需实测。

![同 NUMA、384 页、Qwen3.8-Flash-Next FP8 全注意力 KV、TP1、12 层的逐层回迁微测。与类 decode 矩阵乘并行时，VR200 默认到 16 CTA 为 2598 到 884 微秒，GB300 默认到 8 CTA 为 2377 到 1523 微秒。](assets/hicache-quota.png)

## H20 的调参表覆盖哪些组合

SGLang #56573 为 Qwen4-35B-A3B 添加 Triton 3.8.0 的十份 MoE up/down 表，覆盖 FP8 TP1/2/4、BF16 TP2/4，另修正启用 TMA 时的调用路径。BF16 TP1 不在本组。作者从 Qwen4 FP8 服务导出的路由，用作 BF16 和各 TP 的调参与内核对照输入。服务端 ShareGPT A/B 与跨模型随机路由为另行测试。两份模型卡用作原权重背景。[PR #56573](https://github.com/sgl-project/sglang/pull/56573) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/56573/files?per_page=100) · [BF16 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [FP8 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8/raw/96ea0a8503cae69ab63ba4710bce595e50d2998e/README.md)

NVIDIA 技术博客按首页所见范围核对，TensorRT-LLM release 首屏时间早于主窗。跨仓计算和数据通路各读两页且仍有续页。[技术博客](https://developer.nvidia.com/blog/) · [TensorRT-LLM release](https://api.github.com/repos/NVIDIA/TensorRT-LLM/releases?per_page=15) · [计算首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-12T22%3A20%3A00Z..2026-12-13T22%3A20%3A00Z&sort=updated) · [计算第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-12T22%3A20%3A00Z..2026-12-13T22%3A20%3A00Z&sort=updated) · [数据通路首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-12T22%3A20%3A00Z..2026-12-13T22%3A20%3A00Z&sort=updated) · [数据通路第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-12T22%3A20%3A00Z..2026-12-13T22%3A20%3A00Z&sort=updated)
