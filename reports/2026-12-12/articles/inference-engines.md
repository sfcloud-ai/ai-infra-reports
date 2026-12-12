# 推理引擎每日变动｜NIXL 异常收尾、Kimi 专家冗余与指标进程

## vLLM

#73333 修补 NIXL 二级对象存储的提交失败路径。注册、准备和传输中的异常或失败返回会触发逆序释放已取得的句柄和注册资源，再登记失败任务，让上层轮询有结果可收，并释放主层读取引用。作者在较早提交 db0a5419 的 macOS CPU 环境用 mock NIXL 报告 198 项测试断言通过。常规结束时 MPS/TVM-FFI 析构导致退出码 139，在析构前主动退出才得到退出码 0。真实 NIXL 设备结果仍待核。同仓 XPU 缓存和 Ampere NVFP4 见[GPU 服务](/ai-infra-reports/2026-12-12/model-serving-gpu/)与[硬件平台](/ai-infra-reports/2026-12-12/hardware-status/)。[PR #73333](https://github.com/vllm-project/vllm/pull/73333) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/73333/files?per_page=100)

closed PR 查两页，第二页跨过主窗下界，首页更新时间并非严格倒序。release 首屏 20 条的最新发布时间为 12 月 8 日 11:07:57 UTC，早于主窗。博客索引与 Rubin 的正文和 Markdown 已读，Rubin 原文只标 12 月 10 日，不能据此确定窗内时点，默认分支提交覆盖仍缺。[PR 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [PR 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [release 首屏](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [vLLM 博客索引](https://vllm.ai/blog/archive) · [Rubin 正文](https://vllm.ai/blog/2026-12-10-kimi-k31-pro-vera-rubin) · [Rubin Markdown 原件](https://raw.githubusercontent.com/vllm-project/vllm-project.github.io/refs/heads/main/_posts/2026-12-10-kimi-k31-pro-vera-rubin.md)

## SGLang

#57195 让 Kimi-K3 的专家并行负载均衡接受冗余槽。以 Kimi-K3.1 的 896 个逻辑专家为例，加 16 槽后是 912 个物理槽，EP24 每 rank 38 槽。PR 作者在六节点 24 张 GB300、MegaMoE 上，用 daba845f5e 加该改动以 temperature 1.0、top_p 0.95 跑 200 条 GSM8K，报告 98.5%、无请求错误，在线平衡八次，每次 2.6 至 4.0 秒。该记录覆盖可运行性和准确率。原 PR 未测速，也未覆盖其他 MoE A2A 后端、ROCm 或与推测解码合用。[PR #57195](https://github.com/sgl-project/sglang/pull/57195) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/57195/files?per_page=100)

#56463 把多进程 Prometheus 注册表的渲染交给同一 HTTP worker 的辅助进程。辅助进程在首次抓取时启动，经管道串行返回。同一次交换超时、进程退出或协议异常时，这次抓取返回 503，下一次可启动新进程。作者 CPU 单测覆盖返回体一致、等待渲染期间事件循环仍运行及故障重启，未报告 token 流的定量变化。页移动等待和 Ergo 分见[GPU 服务](/ai-infra-reports/2026-12-12/model-serving-gpu/)及[模型与架构](/ai-infra-reports/2026-12-12/model-architecture-status/)。[PR #56463](https://github.com/sgl-project/sglang/pull/56463) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/56463/files?per_page=100)

closed PR 第三页跨过主窗下界，仍有第四页。release 首屏 20 条的最新发布时间为 12 月 4 日 22:25:32 UTC。SGLang 与 LMSYS 博客只完成已列范围，GR 文章标 12 月 11 日，所链接的 v1.0.0 release 有独立的 12 月 4 日 UTC 时间。默认分支提交、部分正文及发布时间仍有覆盖缺口。[PR 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [PR 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [PR 第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [release 首屏](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [SGLang 博客索引](https://www.sglang.io/blog) · [LMSYS 博客索引](https://www.lmsys.org/blog/) · [GR 原文](https://www.lmsys.org/blog/2026-12-11-sglang-generative-retrieval)

## DeepInfer

本期查询的 closed PR 共 50 条，首条更新时间为 12 月 10 日 08:07:08 UTC，早于下界。release 接口返回零条。已读官方 README 和文章索引返回范围，仍缺默认分支提交及独立文章的完整时点。[closed PR 列表](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [release 返回](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [官方文章入口](https://api.github.com/repos/deepseek-ai/DeepInfer/readme) · [原 README](https://raw.githubusercontent.com/deepseek-ai/DeepInfer/main/README.md)
