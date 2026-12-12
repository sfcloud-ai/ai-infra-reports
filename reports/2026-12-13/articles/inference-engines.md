# 推理引擎每日变动｜稀疏预填充去掉对齐特化，Qwen4 启动可选预读

## vLLM

#72578 针对 DeepSeek-V4 稀疏预填充的 CombineTopkSwaIndicesKernel。分块预填充会让切片指针落到预热没覆盖的对齐组合。该核使用标量访问，补丁去掉这些指针的对齐特化。作者在 8 张 H100 80 GB、TP8、DeepSeek-V4-Flash-0731 的分块流量下，用 main 3b3ffc977 的 wheel 对比同 wheel 覆盖 dd09255903 的 cache_utils.py。健康检查后，该核运行时编译由 48 次降至零，原来每次停顿 70 至 122 ms。另一组常规 bench 未触发相同路径。XPU 调用该核但作者未在 XPU 测试，ROCm 走另一实现。[PR #72578](https://github.com/vllm-project/vllm/pull/72578) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/72578/files?per_page=100)

closed PR 第三页跨过主窗下界，仍有续页。release 首屏最新日期为 12 月 8 日，早于主窗。默认分支提交与部分博客正文仍有缺口。ZAYA、GDN 与 MI355X 见[前沿小模型](/ai-infra-reports/2026-12-13/small-model-status/)、[模型与架构](/ai-infra-reports/2026-12-13/model-architecture-status/)和[硬件与算力平台](/ai-infra-reports/2026-12-13/hardware-status/)。[PR 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [PR 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [PR 第三页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [release 首屏](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [博客索引](https://vllm.ai/blog/archive)

## SGLang

#55888 可在启动导入阶段预读本地 checkpoint 到 Linux 页缓存，默认关闭。检查点超过可用主机内存余量一半时跳过预读，网络和 FUSE 存储也走各自路径。Qwen4 loader 另将专家名匹配改为字典查找，并按块转换 Marlin 的 MoE FP4 scale。此前 main 已合入 MTP 草稿权重按 shard 选择以及 Marlin 编译选择，本次对照关注目标权重加载。作者在一张 RTX PRO 6000 上使用 Qwen4-35B-A3B NVFP4、NEXTN 和 qwen4 分支，从冷页缓存、空 JIT 缓存首启。GCP 持久盘约为单读流 0.4 GB/s、11 读流合计 2.5 GB/s。预读与导入并行，目标权重加载阶段从 138.69 降至 19.60 秒。该指标排除了 MTP 草稿权重加载，只覆盖目标权重阶段。[PR #55888](https://github.com/sgl-project/sglang/pull/55888) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55888/files?per_page=100)

closed PR 第二页已越过主窗下界，仍有第三页。#57550、#57551、#57552 的合入目的地均为非默认分支。release 首屏最新是 12 月 4 日 UTC。SGLang 与 LMSYS 博客仍有正文或时点缺口，GR 文章的 12 月 11 日日历日期与关联 release 分开记。HiCache 和 gfx942 详见[GPU 服务](/ai-infra-reports/2026-12-13/model-serving-gpu/)与[硬件与算力平台](/ai-infra-reports/2026-12-13/hardware-status/)。[PR 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [PR 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [release 首屏](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [SGLang 博客](https://www.sglang.io/blog) · [LMSYS 博客](https://www.lmsys.org/blog/) · [GR 原文](https://www.lmsys.org/blog/2026-12-11-sglang-generative-retrieval)

## DeepInfer

closed PR 接口实返 51 条。其中 #182 更新时间在主窗内，merged_at 为空，保留为 ModelScope 接入线索。release 接口返回零条，文章入口只能支持当前所读范围，独立文章时点和默认分支提交仍缺。[closed PR 列表](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [release 返回](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [官方文章入口](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
