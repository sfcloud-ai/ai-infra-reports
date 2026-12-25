# vLLM 0.36.0 发布，安装包和发布页相隔约四分钟

## vLLM

12 月 25 日北京时间 18:17:15，[PyPI 文件清单](https://pypi.org/pypi/vllm/0.36.0/json)记录 Linux x86_64 的 cp311-abi3 wheel 上传，所查记录未撤回。18:21:27，[GitHub 发布记录](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [0.36.0 说明](https://github.com/vllm-project/vllm/releases/tag/v0.36.0)显示正式版发布。两处记录对应同一次版本更新。

[标签引用](https://api.github.com/repos/vllm-project/vllm/git/ref/tags/v0.36.0) · [目标提交](https://api.github.com/repos/vllm-project/vllm/git/commits/770a0d5eab903ce8c34f7fd24334cb190dabae94)指向 770a0d5e，提交时间为北京时间 12 月 25 日 06:26:14。打标时刻未核实。发布说明列出 Qwen4 MoE 在 NVIDIA、AMD ROCm 和 Intel XPU 上的支持，不能据此判断权重何时首发。

本期未下载或运行安装包。[分层抢占写回](/ai-infra-reports/2026-12-26/model-serving-gpu/)与[SM12x 编译器检查](/ai-infra-reports/2026-12-26/hardware-status/)按主线合入单列。选择镜像时先对照版本固定依赖，再在目标设备验证模型加载和长请求恢复。

## SGLang

[版本列表](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20)首条在 12 月 22 日，早于主窗。主线上的[稀疏索引修复](/ai-infra-reports/2026-12-26/model-architecture-status/)与[视觉编码量化](/ai-infra-reports/2026-12-26/small-model-status/)各有独立条件，不能据合入时间认定它们已进入该版本。

## DeepInfer

[关闭记录](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed)返回 53 条，最近更新在 12 月 18 日，未见主窗合入。[仓库说明](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)只覆盖该入口，独立技术文章、默认分支提交和发行记录仍未查全。

本期按更新时间读取 vLLM 两页、SGLang 三页，再核对目标分支和合入时间。[vLLM 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [SGLang 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed)。关闭记录不能覆盖所有直接提交。
