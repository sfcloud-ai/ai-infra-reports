# GLM-5.4 怎么起服务？两份新配方给出不同起点

## vLLM

#77221 为默认 MXFP8 检查点加入部署配方。作者提交说明中明确，当时模型代码还未进入主线，因此 NVIDIA 与 ROCm 均指向专用 glm54 镜像。Blackwell 列 GB300、B300，AMD gfx950 列 MI350X、MI355X。不能据此认定任意常规版本可直接加载。[PR #77221](https://github.com/vllm-project/vllm/pull/77221) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/77221/files?per_page=100) · [vLLM 部署文章](https://vllm.ai/blog/2026-12-23-glm54-day0)

复现时先固定镜像摘要与权重版本，核对张量、数据和专家并行参数。先测短请求的输出，再拉长上下文，记录每卡 KV 余量和抢占次数。[循环层的缓存验证](/ai-infra-reports/2026-12-24/model-architecture-status/)应单独执行。

## SGLang

#60943 的选择器按交互、高吞吐、长上下文和预填充解码分离组织配置。作者列出 11 种硬件选择、81 份配方，命令行可导出 28 条单节点启动命令。配置数量不能当成实测通过数。[PR #60943](https://github.com/sgl-project/sglang/pull/60943) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/60943/files?per_page=100) · [同版本选择器源码](https://raw.githubusercontent.com/sgl-project/sglang/69c51716a1b7a151958a0fe9f9ac1bbc6f58f941/docs/src/snippets/configs/zai-org/glm-5.4.jsx) · [部署文章](https://www.sglang.io/blog/glm-5.4-day0-support)

同版本源码可核对选择器逻辑，文件列表中 JSX 和示意图仍缺内联差异。两篇部署文章和[LMSYS H200 文章](https://www.lmsys.org/blog/2026-12-23-deepseek-v41-flash-h200-1p1d/)只按页面日期使用。[vLLM 订阅源](https://vllm.ai/blog/rss.xml)的午夜时间也不能确定公告上线时分。

## DeepInfer

[关闭列表](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed)共 53 条，最近更新时间为 12 月 18 日，未见主窗合入。[仓库说明](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)无法覆盖独立文章、版本和默认分支的全部变动。

本期 vLLM 读取两页，SGLang 读取七页。[vLLM 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [SGLang 第七页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=7&per_page=100&sort=updated&state=closed) · [vLLM 版本](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [SGLang 版本](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20)。两家所读版本列表首条均早于主窗，合入时间和版本发布时间分开记录。
