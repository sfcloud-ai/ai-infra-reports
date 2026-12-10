# 推理引擎｜ROCm 稀疏上下文并行与三仓巡检

## vLLM

#66322 为 AITER 稀疏 MLA 接入 prefill context parallelism（PCP）与 decode context parallelism（DCP）。Prefill 汇聚潜变量 KV 与 indexer K；解码各 rank 先作本地 top-k，再结合 AITER LSE。两种并行同时启用时同步复制的解码行，并归并全局 top-k。PCP+DCP 使用 FP8 KV。DCP 拒绝 sinks 与不带 RoPE 的 BF16 组合。[vLLM PR #66322](https://github.com/vllm-project/vllm/pull/66322) · [同 head 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/66322/files?per_page=100)

PR 作者验证段明确写 4× MI350X（gfx950）、amd/GLM-5.2-MXFP4。TP1-PCP4-DCP4-EP 配置的 GSM8K 测试为 1,319 题、5-shot，十次均过作者门槛，平均 0.9248。该数字是正确性回归。[作者验证段](https://github.com/vllm-project/vllm/pull/66322)

其余合入见 [GPU 服务](/ai-infra-reports/2026-12-10/model-serving-gpu/) 与 [小模型](/ai-infra-reports/2026-12-10/small-model-status/)。官方 NVIDIA NIM 文章作部署配置背景；三个 PR 页面跨过主窗下界，release 首页仍有下一页，默认分支提交未独立查。[PR 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [PR 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [PR 第三页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [release 首页](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [官方博客索引](https://vllm.ai/blog/archive) · [NIM 技术正文](https://vllm.ai/blog/2026-12-09-vllm-nvidia-nim-open-model-inference)

## SGLang

本期合入见 [Qwen4 HIP 路径](/ai-infra-reports/2026-12-10/model-architecture-status/) 与 [Bolt GGUF](/ai-infra-reports/2026-12-10/small-model-status/)。PR 三页跨过主窗下界，release 首页还有下一页，默认分支提交未独立查。Voxt 官文只有日期粒度，本期仅留为线索。[PR 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [PR 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [PR 第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [release 首页](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [SGLang 博客](https://www.sglang.io/blog) · [Voxt 正文](https://www.sglang.io/blog/voxt-dictation) · [LMSYS 博客](https://www.lmsys.org/blog/)

## DeepInfer

所读关闭 PR 首页已越过主窗下界，release 响应为空，技术文章证据限 README 索引。默认分支提交和独立技术正文仍有缺口。[关闭 PR 首页](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [release 响应](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [技术索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
