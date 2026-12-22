# SGLang 发布 v1.0.1，vLLM 重估草稿验证成本

## vLLM

自适应验证要决定一次验证几枚草稿，目标是每毫秒接受更多词元。旧表在固定 8K 上下文中每请求采一枚词元，多一枚就多了一整条请求的 KV 读取。实际增加草稿时，请求上下文却可以复用。[PR #74608](https://github.com/vllm-project/vllm/pull/74608) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74608/files?per_page=100)

#74608 在配置长度和其八分之一处采样，分开拟合词元计算和 KV 读取，再按当前批次的上下文估算成本。应分长短提示复测最优草稿数。另见[抢占写回和异步预留](/ai-infra-reports/2026-12-23/model-serving-gpu/)。[发布列表](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20)首条早于主窗，本期主线合入单独记录。

## SGLang

[发布记录](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [v1.0.1 说明](https://github.com/sgl-project/sglang/releases/tag/v1.0.1)显示正式版发布于北京时间 12 月 22 日 13:08:06。版本说明列出 Qwen4-35B-A3B 和 Amazon Ergo 等模型支持，不能从引擎支持日期推断权重开放时间。

对 GB300 上的 Kimi-K3.1，发布方报告 shared-experts-dwdp-size 可让预填充约快 12%，dense-dwdp-size 则可多容纳约 9% KV。两项对应不同设置，不能相加。前者适合优先验证长提示等待，后者应先看 KV 容量是否限制并发。[GB10 分派](/ai-infra-reports/2026-12-23/hardware-status/)和[单卡 GDN 调整](/ai-infra-reports/2026-12-23/small-model-status/)合入时间较晚，本期不将它们归入该版本。

## DeepInfer

[已关闭 PR 列表](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed)返回 53 条，最新更新时间在 12 月 18 日，未见主窗合入。[仓库说明](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)只覆盖该入口，独立文章、发行版和默认分支提交仍未查全。

vLLM 与 SGLang 各查三页关闭记录，按目标分支和合入时间筛选。[vLLM 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [SGLang 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed)。两家博客、LMSYS 及备用入口读取中断，不能据此断言没有更新。
