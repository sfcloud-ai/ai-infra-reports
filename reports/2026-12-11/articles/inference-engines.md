# 推理引擎每日变动｜DeepInfer 修订离线计分，三仓分项核查

## vLLM

12 月 10 日（UTC）合入的 #71685 改进混合模型的 NIXL pull，#52962 增加 Mamba2 的状态精度选项。Ergo 的 #72928 带来随并发变化的后端取舍。#73429 合入运行配方，实现 #73426 仍开放。复现前先对齐具体版本与硬件。详见 [GPU 服务](/ai-infra-reports/2026-12-11/model-serving-gpu/)、[模型与架构](/ai-infra-reports/2026-12-11/model-architecture-status/)、[硬件平台](/ai-infra-reports/2026-12-11/hardware-status/) 和 [前沿小模型](/ai-infra-reports/2026-12-11/small-model-status/)。[NIXL 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71685/files?per_page=100) · [状态缓存补丁](https://api.github.com/repos/vllm-project/vllm/pulls/52962/files?per_page=100) · [Ergo 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/72928/files?per_page=100) · [配方](https://api.github.com/repos/vllm-project/vllm/pulls/73429/files?per_page=100) · [实现状态](https://api.github.com/repos/vllm-project/vllm/pulls/73426)

关闭 PR 读三页，已越过主窗下界。发布列表查看首屏 20 条。已读 ZAYA 与 Kimi Rubin 两篇 HTML，页面分别只标 12 月 10 日和 9 日，时点精度不足。对应的两项 Markdown 请求均未发出。[PR 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发布列表](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [博客目录](https://vllm.ai/blog/archive) · [ZAYA 原文](https://vllm.ai/blog/2026-12-10-zaya1.5-8b-diffusion) · [Kimi Rubin 原文](https://vllm.ai/blog/2026-12-09-kimi-k31-pro-vera-rubin)

## SGLang

同日合入的 #55025 为词表投影增加分组，#55046 的 ReplaySSM 验证核默认关闭。启用前分别核对 NVLink 拓扑与检查点格式，详见 [硬件与算力平台](/ai-infra-reports/2026-12-11/hardware-status/)。关闭 PR 三页已到主窗下界，发布列表读首屏 20 条。SGLang 与 LMSYS 博客索引已读，链接正文仍有缺口。[词表分片补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55025/files?per_page=100) · [验证核补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55046/files?per_page=100) · [PR 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发布列表](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [SGLang 博客](https://www.sglang.io/blog) · [LMSYS 博客](https://www.lmsys.org/blog/)

## DeepInfer

12 月 10 日 03:53 UTC 合入的 #397 修订离线 rollout 计分。AIME 抽取最终 boxed 答案时更明确地处理带符号整数和逗号分组。未完成的 rollout 在送交模型裁判前判错，解析率的分母只计实际送交的 rollout。HLE 的不确定回复记作未解析。跨版本比较历史成绩时，应先统一答案抽取和分母。[PR #397](https://github.com/deepseek-ai/DeepInfer/pull/397) · [代码与补丁](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls/397/files?per_page=100)

作者用本地回环裁判跑通 33 个计分命令行用例。验证范围为离线评分逻辑。关闭 PR 首页已越过主窗下界，发布列表返回空，README 的历史技术链接仍未逐篇读完。三个仓库均未独立核查默认分支提交。[关闭 PR 首页](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [发布列表](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [项目 README](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
