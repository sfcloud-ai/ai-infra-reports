# 推理引擎每日变动：SGLang Diffusion 加入可选的顺序阶段部署

## vLLM

本期 vLLM 合入包括 MiniMax mono decode 的 ROCm UMBP KV、Inkling 2 的 Rubin SM107 专用表、DeepSeek-V4.1-Flash 的预填充索引，以及 Qwen4Exp 的 FP8 Q。各项配置和测试条件见服务、硬件和架构页。[UMBP](https://github.com/vllm-project/vllm/pull/68646) · [Rubin](https://github.com/vllm-project/vllm/pull/70185) · [DeepSelect](https://github.com/vllm-project/vllm/pull/66352) · [FP8 Q](https://github.com/vllm-project/vllm/pull/70349)

## SGLang

11 月 28 日 23:38 合入的 #45394 为 SGLang Diffusion 增加实验性的顺序阶段部署，需显式启用。部署文件将相邻阶段编组，并指定 worker、GPU 和副本。各组只加载本组组件，可单独部署编码器。各组传递请求上下文，其中张量经 Mooncake，元数据走 CPU RPC。[原 PR](https://github.com/sgl-project/sglang/pull/45394) · [部署文档、运行时和测试](https://api.github.com/repos/sgl-project/sglang/pulls/45394/files?page=1&per_page=100)

自动上下文传输覆盖顺序阶段，分叉汇合仍依赖显式字段约定。实际运营还要计入跨组传输、队列与副本调度。原件包含分组和传输测试，任意拓扑的端到端收益仍待测。Mooncake 尾页租约与 GLM gfx950 小批 MoE 的结果分别见服务页与架构页。[尾页租约](https://github.com/sgl-project/sglang/pull/53586) · [gfx950 解码](https://github.com/sgl-project/sglang/pull/41871)

## DeepInfer

本期官方已关闭 PR 首屏去重为 32 项，未见主窗合入。open-infra README 保存了历史基础设施项目，仍缺可归入主窗的独立文章正文。该查询范围之外的分支、发行版与实际部署需另有证据。[官方 closed PR 列表](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [官方基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme)

## 本期分页和文章边界

vLLM 已关闭 PR 查一页、去重 100 项。SGLang 查两页、去重 194 项。两者均到达 24 小时下界，未查到 72 小时下界，也未覆盖完整的 commits 与 releases。[vLLM 列表](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [SGLang 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

vLLM 官方归档可见 ERNIE 和 vLLM-GR 的 11 月 24 日条目。LMSYS 目录可见 11 月 27 日 Intel 条目，本期未取得上述文章正文和完整发表时间。SGLang 官方博客已读。三家模型文章入口连接失败的范围见架构页。[vLLM 官方归档](https://vllm.ai/blog/archive) · [LMSYS 目录](https://www.lmsys.org/blog/) · [SGLang 博客](https://www.sglang.io/blog)
