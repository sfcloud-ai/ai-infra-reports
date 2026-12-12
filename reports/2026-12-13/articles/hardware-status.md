# 硬件与算力平台｜gfx942 上转权重与 MI355X 的 PD 配方

## gfx942 可加载 MiniMax-M3 的 Quark MXFP4

SGLang #50797 让 gfx942 上的 Quark MXFP4 MoE 走已有的 Triton W4A16 上转路径，使用 BF16 激活，并按相应配置处理带截断的 SwiGLU。MI300X 和 MI325X 走同一 gfx942 路径，gfx950 的 AITER FP4 路径保持原选择。[PR #50797](https://github.com/sgl-project/sglang/pull/50797) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/50797/files?per_page=100)

作者只实测两张 MI325X、TP2，使用原 ROCm 镜像加此补丁。GSM8K 1,319 题、greedy、输出上限 2,048、按 boxed 答案解析，报告 92.0%，截断 0.6%。未调优的候选路径在并发 48 时观察到约 530 token/s decode，单请求约 27 token/s。原路径会在 gfx942 启动失败，因此这组数据没有运行中的旧路径对照，也不代表原生 FP4 算子吞吐。

## MI355X 配方写明 prefill、decode 与 KV 传输

vLLM #71891 添加显式选择的 mi355x_agentx_pd 配方，面向 DeepSeek-V4.1-Flash，常规 prefill 用 DEP2，decode 用 DEP8，跨角色通过 Mooncake RDMA 传 KV，prefill 侧配置 SimpleCPUOffload。原 InferenceX 2,048 并发点改用两个 DEP4 prefill worker，整点共 16 张卡。两个角色采用 canonical KV、FP8 E4M3 KV、MXFP4 索引缓存与 5 token DSpark。配方依赖原文所列 main nightly 和组件。评估配方时可分开计 GPU 与主机 KV 容量，并记录每个角色的拓扑与网卡配置。[PR #71891](https://github.com/vllm-project/vllm/pull/71891) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71891/files?per_page=100)

ROCm/mori 的发布列表和提交查询分别核对。计算与数据通路各读两页，均仍有第三页。提交线索与正式 release 分开使用。[mori 发布列表](https://api.github.com/repos/ROCm/mori/releases?per_page=15) · [mori 提交查询](https://api.github.com/repos/ROCm/mori/commits?per_page=20&since=2026-12-11T22%3A20%3A00Z&until=2026-12-12T22%3A20%3A00Z) · [计算首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-11T22%3A20%3A00Z..2026-12-12T22%3A20%3A00Z&sort=updated) · [计算第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-11T22%3A20%3A00Z..2026-12-12T22%3A20%3A00Z&sort=updated) · [数据通路首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-11T22%3A20%3A00Z..2026-12-12T22%3A20%3A00Z&sort=updated) · [数据通路第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-11T22%3A20%3A00Z..2026-12-12T22%3A20%3A00Z&sort=updated)
