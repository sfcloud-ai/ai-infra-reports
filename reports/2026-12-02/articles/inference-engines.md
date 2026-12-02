# 推理引擎每日变动：vLLM 调优、SGLang 草稿环和 DeepInfer 实查范围

## vLLM

#69184 为 Blackwell 上特定 Qwen3-30B-A3B FP8 形状补 batch-invariant Triton MoE 配置，单 GB300 调优结果见硬件专题。官方博客另有 Ergo 首日适配，涉及专家内核路径和服务配置。已读 closed PR 两页并越过 24 小时主窗下界，仍有下一页。72 小时回看及 release、commit 没有查全。[合入说明](https://github.com/vllm-project/vllm/pull/69184) · [配置补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69184/files?per_page=100) · [closed PR 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [Ergo 首日适配](https://vllm.ai/blog/2026-12-01-amazon-ergo)

## SGLang

#48842 将 DFlash 请求私有草稿 KV 环接到 FA3 和 NIXL，P/D 交接时还原逻辑窗口下界。部署条件与对应 H200 实验见模型服务专题。官方博客发布了 Ergo 首日适配文档。closed PR 两页的第二页越过主窗下界，第一页有逆序，且仍有续页。72 小时回看及 release、commit 没有查全。[合入说明](https://github.com/sgl-project/sglang/pull/48842) · [草稿环补丁](https://api.github.com/repos/sgl-project/sglang/pulls/48842/files?per_page=100) · [closed PR 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [Ergo 首日适配](https://www.sglang.io/blog/amazon-ergo-day0-support)

## DeepInfer

已读官方 closed PR 列表与 DeepSeek 公开的基础设施 README 目录，后者收录历史项目和资料。这批材料支持目录状态，技术文章正文和引擎发布检查仍不完整。LMSYS 目录内的 Ergo 是本期同一个发布；目录中 Iris 只有日历日，当前材料不足以核定其正文与入窗时间。[DeepInfer closed PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [官方基础设施 README](https://api.github.com/repos/deepseek-ai/open-infra-index/readme) · [LMSYS 文章目录](https://www.lmsys.org/blog/)
