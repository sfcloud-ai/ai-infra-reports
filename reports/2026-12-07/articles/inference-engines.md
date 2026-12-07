# 推理引擎每日变动｜Mooncake NVLink 整对象暂存

## vLLM

本期 [H200 小行数 GEMM #72187](/ai-infra-reports/2026-12-07/hardware-status/) 和 [GDN ReplaySSM #71166](/ai-infra-reports/2026-12-07/model-architecture-status/) 在所属专题登记。closed PR 首屏 100 条越过下界，默认分支窗口返回 33 个 commits。发布首屏有续页，扩窗和分支范围仍有限。[closed PR 首屏](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [默认分支窗口](https://api.github.com/repos/vllm-project/vllm/commits?per_page=100&since=2026-12-05T22%3A20%3A00Z&until=2026-12-06T22%3A20%3A00Z) · [发布首屏](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [官方博客索引](https://vllm.ai/blog/archive)

## SGLang

#53973 北京时间 12 月 6 日 17:38 合入。开启暂存后，每个对象用一个 range，同一批 range 可合在一次 Mooncake 调用中，整块先进每 rank GPU 缓冲。每批执行一次 Triton scatter，按层还原到各池，超容量则分批复用缓冲。它同时用于 `layer_wise` 与 `prefetch`，要求 `nvlink` 且默认关闭，缓冲需要独立计入 HBM。配套的 [HBM 段 #53975](/ai-infra-reports/2026-12-07/model-serving-gpu/) 负责提供借出的空间；[HIP VMM #54956](/ai-infra-reports/2026-12-07/small-model-status/) 则复用同模型权重。[整对象读取原 PR](https://github.com/sgl-project/sglang/pull/53973) · [暂存、传输约束与测试补丁](https://api.github.com/repos/sgl-project/sglang/pulls/53973/files?per_page=100)

作者在 B300 跑 MiniMax-M3.1-Flash、TP2、NVLink、2048 MB staging。一个 64K 请求在整个前缀都命中 Mooncake 的条件下，旧版池命中 TTFT 832 ms，新暂存路径 89 ms，本地设备命中 58 ms。另一个合成微基准在 B300 的 CUDA IPC 路径按层范围读 10.4 GB/s、整对象读 317 GB/s。微基准的 RDMA 行只是比较读取粒度，产品暂存仍限 NVLink。本期与此前 #53143 的预填充流水线恢复分开。[单请求 TTFT 与传输微基准分表](https://github.com/sgl-project/sglang/pull/53973)

closed PR 实取两页，第二页跨下界；默认分支主窗有 52 个 commits，发布首屏有下一页。SGLang 和 LMSYS 文章的实查范围以留存索引为准。[closed PR 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [默认分支窗口](https://api.github.com/repos/sgl-project/sglang/commits?per_page=100&since=2026-12-05T22%3A20%3A00Z&until=2026-12-06T22%3A20%3A00Z) · [发布首屏](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [SGLang 博客索引](https://www.sglang.io/blog) · [LMSYS 博客索引](https://www.lmsys.org/blog/)

## DeepInfer

closed PR 首屏 48 条，在本期主窗内没有合入。独立的 releases 和默认分支窗口 commits 查询返回空。官方基础设施 README 覆盖项目索引，文章正文仍有缺口。[closed PR 首屏](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [默认分支窗口](https://api.github.com/repos/deepseek-ai/DeepInfer/commits?per_page=100&since=2026-12-05T22%3A20%3A00Z&until=2026-12-06T22%3A20%3A00Z) · [发布列表](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [官方基础设施索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
