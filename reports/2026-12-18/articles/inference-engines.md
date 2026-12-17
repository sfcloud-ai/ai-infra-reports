# 推理引擎｜vLLM 分开处理共享映射清理和微批状态

## vLLM

**谁负责移除共享路径？** 重启时，所有进程都可能打开已有文件。仅凭创建者身份无法确定谁负责移除 /dev/shm 下的 KV 卸载映射路径。CPU 卸载现在在每个 DP 引擎内指定责任方。分层缓存的工作进程先映射，由调度器完成映射和同步后移除路径。若启动中止，专用清理路径负责移除遗留文件。正常退出只释放进程本地张量、映射及描述符。作者报告两份相关测试文件中 106 项通过，仍需单独评估多租户隔离。[PR #53073](https://github.com/vllm-project/vllm/pull/53073) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/53073/files?per_page=100)

**两个微批不能共用一份步骤状态。** HiSparse 在双批重叠执行时分别保存批量大小、请求偏移和换入行，避免第二批覆盖第一批的上下文。主机镜像在步骤结束时统一提交。[PR #71629](https://github.com/vllm-project/vllm/pull/71629) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71629/files?per_page=100)

作者在 fc3806da39 上用两张 H200、缩小的 DeepSeek-V3.2 假权重配置、TP1 和 DP2 测试。关闭 MTP 时 32 个请求与关闭双批重叠的对照一致。启用单草稿词元 MTP 后，一个 rank 的第二微批完全落在图填充区时，FULL 图仍触发非法访存。主线关闭 HiSparse 也可复现。验收应覆盖 DP 负载不均和图填充边界。

[关闭 PR 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发行首页](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20)中，前两页时间顺序有逆序，第三页越过主窗下界。发行首页未见窗内发布，默认分支提交未查全。

## SGLang

[PR #47673](https://github.com/sgl-project/sglang/pull/47673) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/47673/files?per_page=100) 把静态表分片交给 Mooncake，[PR #51629](https://github.com/sgl-project/sglang/pull/51629) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/51629/files?per_page=100) 为 SM107 增加 W4A4 路径。两项分别见[主机分片实验](/ai-infra-reports/2026-12-18/model-serving-gpu/)和[Rubin 集群对照](/ai-infra-reports/2026-12-18/hardware-status/)，索引各计一次。

[关闭 PR 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发行首页](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20)读到主窗下界之前。发行首页未见窗内发布，未独立查全默认分支提交。[vLLM 的 MI355X 文章](https://vllm.ai/blog/2026-12-16-kimi-k31-pro-di-mi355x) · [OneTrans 文章](https://vllm.ai/blog/2026-12-16-vllm-gr-onetrans-production-serving) · [LMSYS 的 GLM 文章](https://www.lmsys.org/blog/2026-12-16-glm53-mxfp4-h200/)只标明 12 月 16 日，无法据此确定是否落在主窗内。

## DeepInfer

[关闭 PR 首屏](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed)越过主窗下界，#113 和 #182 没有合入时间，#397 的合入早于主窗。[技术索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)中的链接未逐篇核查，独立发行及提交记录也未查全。
