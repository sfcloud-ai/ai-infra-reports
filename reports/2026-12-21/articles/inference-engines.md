# 图捕获结束后，SGLang 怎样确定 KV 池大小？

## vLLM

本期按北京时间 12 月 20 日 06:20 至 21 日 06:20 之间合入 main 的时间计入改动。[关闭请求首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [发行列表](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20)分开核对。混合 Mamba 的抢占恢复、块复用和共享前缀回收见[GPU 服务页](/ai-infra-reports/2026-12-21/model-serving-gpu/)。上线前先核镜像包含的提交，不能仅凭合入日期推断发行版本。

## SGLang

自动定容系列的第五步 #55306 处理解码上下文并行（DCP）。图捕获后若调整 KV 池，分配器可用的逻辑编号空间需要按 DCP 并行度放大。直接用物理池行数裁剪，会把仍然合法的编号排除在外。编号范围变大并不增加单卡显存。[PR #55306](https://github.com/sgl-project/sglang/pull/55306) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55306/files?per_page=100)

第六步 #55307 处理数据并行注意力。多个进程须共同判断图能否回放，按最大的瞬态占用和最小的空闲量核算容量。排查各卡容量不一致时，应保留每个进程捕获前后的空闲量和回放决定，混合执行仍可能走即时路径。这里只计这两步新增的逻辑。[PR #55307](https://github.com/sgl-project/sglang/pull/55307) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55307/files?per_page=100)

[关闭请求一](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [关闭请求二](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [发行列表](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20)中，#59821 的目标分支不是 main，未算入主线。另见[ROCm 短卷积切分](/ai-infra-reports/2026-12-21/model-architecture-status/)。

## DeepInfer

[关闭请求列表](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed)返回 53 条，最近更新时间早于主窗，未见窗内合入。[文章索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)没有逐篇读完，独立发行和默认分支提交未查全。

三仓关闭请求均已读到主窗下界，不能覆盖所有直接提交。vLLM、SGLang、LMSYS 的博客及备用入口读取中断，无法判断文章更新情况。
