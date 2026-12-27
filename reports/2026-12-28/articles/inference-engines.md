# 同一个 TP4 模型，怎样只让注意力层分担预填充？

## vLLM

vLLM #71466 允许按层设置张量并行 TP、预填充上下文并行 PCP 和解码上下文并行 DCP。子组默认继承上级设置，模型全局拓扑单独保留。两个文件列表合计 135 个文件。[PR #71466](https://github.com/vllm-project/vllm/pull/71466) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71466/files?per_page=100) · [补丁第二页](https://api.github.com/repositories/599547518/pulls/71466/files?page=2&per_page=100)

以模型 TP4 为例，设置 -pcp.attention 2 后，每对秩分担预填充。注意力 TP 与 PCP 的乘积必须等于模型 TP，指定一个值后另一个随之确定。需要单独切分索引器 KV 的模型可以设置 -dcp.indexer 4，前提是模型有索引器组。

显式覆盖没有任何层使用时，单流水线阶段会启动失败。多阶段时，其他阶段可能用到该配置，所以仅警告。若后端无法按词元拆分单步计算，-pcp.attention 会被忽略。查询投影的 -pcp.q_proj 大于 1 时，必须与 -tp 和 -pcp.attention 相等，不支持 DCP、LoRA、HiSparse、多流水线阶段或非 CUDA 环境。草稿模型通常不继承目标模型的覆盖项，采用 DCP 的 MLA 草稿模型会保留 -tp.q_proj。

v0.36.0 的 GitHub 发布记录为 12 月 25 日 10:21:27 UTC，仅属 72 小时回看。不能由本期合入推断该版本已经包含改动。[vLLM 发布记录](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20)

## SGLang

本期主线改动见[B300 验证](/ai-infra-reports/2026-12-28/hardware-status/)与[视觉请求显存](/ai-infra-reports/2026-12-28/small-model-status/)。已刊的 v1.0.1 在 12 月 22 日 05:08:06 UTC 发布，仅属 168 小时回看。注释标签时间为 12 月 19 日 00:26:50 UTC，六个安装包同日 03:00 UTC 上传，均早于回看下界。[发布记录](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [标签对象](https://api.github.com/repos/sgl-project/sglang/git/tags/a9f9d96338be7c09a8ceedd11864dd7ccbd37246) · [安装包](https://pypi.org/pypi/sglang/1.0.1/json)

## DeepInfer

已关闭 PR 列表中最新更新时间为 12 月 18 日。仓库说明只提供项目背景，独立技术文章和提交记录仍未查全，不能据此判断整个项目在主窗内没有变化。[已关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [仓库说明](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
