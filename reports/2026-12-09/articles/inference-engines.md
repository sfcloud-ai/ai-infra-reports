# 推理引擎每日变动｜SM80 索引头得分合并

## vLLM

本期 [ROCm #69471](/ai-infra-reports/2026-12-09/model-serving-gpu/)、[Qwen4 XPU #71939](/ai-infra-reports/2026-12-09/model-architecture-status/) 与 [Inkling #71920](/ai-infra-reports/2026-12-09/small-model-status/) 在所属专题登记。closed PR 实读三页过主窗下界，releases 覆盖已读页，博客保留实际索引并单列 MixFusion 回看。默认分支 commits 未独立查询。[closed PR 首屏](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [closed PR 第 3 页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发布列表](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [博客入口](https://vllm.ai/blog/archive)

## SGLang

#54322 于北京时间 12 月 8 日 16:00 合入。在 SM80 的 BF16、32 头、head dim 为 64 或 128 的路径，用一个 Triton kernel 计算并归约索引头分数，减少中间张量，保留原舍入。宽度 ≤1、末维跨步或其他未覆盖的形状走原路径。作者用 A100 PCIe 80GB、torch 2.11+cu129、单 prefill chunk 的 4096×8192 形状，耗时 5.02→4.22 ms，额外峰值 1152→128 MiB，A100 所测输入的数值对照为 372/372 bit-identical，覆盖随机和贴近实际量级的输入，后者包含 fake-FP4 q。这个结果限于组件，原 PR 当时的 main 还缺 SM80 的完整 DeepSeek-V4.1 服务路径。[作者组件对照及服务边界](https://github.com/sgl-project/sglang/pull/54322) · [合并计算、归约和回退补丁](https://api.github.com/repos/sgl-project/sglang/pulls/54322/files?per_page=100)

另见 [XPU HiCache #48600](/ai-infra-reports/2026-12-09/model-serving-gpu/) 和 [B200 FP8 MoE #54069](/ai-infra-reports/2026-12-09/hardware-status/)。closed PR 两页过主窗下界，发布只覆盖实际读取的页面，SGLang 与 LMSYS 博客范围均有限。默认分支 commits 未独立查询。[closed PR 第 2 页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [发布列表](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [SGLang 博客入口](https://www.sglang.io/blog) · [LMSYS 博客入口](https://www.lmsys.org/blog/)

## DeepInfer

closed PR 首屏已越过主窗下界，所查范围无可入选主窗合入。releases 实返空，官方项目 README 留作基础设施资料索引。仍缺独立默认分支提交和完整文章检查。[closed PR 首屏](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [发布查询](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [官方资料索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
