# 推理引擎每日变动｜Mamba 状态回迁与 HiSparse 布局

## vLLM

#73213 让 HiSparse 的 OffloadingConnector 与 HiSparseConnector 对齐布局选择。MLA 用 BLHNC，非 MLA 用 BLNHC。两种布局都让块处于最外层，逐块复制路径不变。作者的触发配置为两张 RTX 5060 Ti 上的 Qwen4-35B-A3B，布局单测在禁用 CUDA 设备时报告 4 项通过。[PR #73213](https://github.com/vllm-project/vllm/pull/73213) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/73213/files?per_page=100)

closed PR 首页越过主窗下界并有续页。release 首屏最新为 12 月 8 日 UTC，早于本期窗口。默认分支提交和部分技术文章正文仍缺。回写及多连接器改动见[GPU 服务](/ai-infra-reports/2026-12-14/model-serving-gpu/)，Qwen GDN 的一致性对照见[前沿小模型](/ai-infra-reports/2026-12-14/small-model-status/)。[closed PR 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [release 首屏](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [博客索引](https://vllm.ai/blog/archive)

## SGLang

#51058 在 host-only Mamba checkpoint 模式中允许只缺自身 Mamba 行的请求随在途 anchor 排队回迁。条件是 anchor 的 KV 尚在设备或回迁中，且该请求无需主机 KV 或窗口行。后续 forward 仍等待本请求的逐层事件，有主机 KV 或窗口行则按原方式重试。作者在 VR200、Qwen3.8-Flash-Next NVFP4、TP1、MTP 的同节点对照中，以 main 19364330801 为基线，三台服务每臂、槽位轮换，重测四请求共享前缀。九组的末个首 token 时延中位数由 173 降至 127 ms，顺序重访及背景 decode 指标仍在组间波动内。[PR #51058](https://github.com/sgl-project/sglang/pull/51058) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/51058/files?per_page=100)

#51059 用既有 kvcacheio Mamba transfer kernel 在流上备份和加载侧状态行，包含短卷积窗口及 n-gram 历史。快路径需要 kernel I/O、CUDA 侧连续张量和同布局的连续 pinned host 缓冲，行长度须为 16 字节的整数倍，两端地址也须 16 字节对齐。direct I/O 或不满足行条件时仍用阻塞复制。作者在 VR200 的函数级调用测量中使用 Qwen3.8-Flash-Next 形状，以 main 19364330801 为基线，每档三次、每次 200 次调用取中位数，原表中主机调用耗时约 2.19–37.6 ms 对 10.5–11.3 µs。主机索引在 CPU 时作者另报 19–22 µs。较早的服务对照以 ba9c86bb7ee 为基线，启用 host-only checkpoint（值为 1），使用前一版专用流有序复制实现，变化在当时的波动范围内。另一组当前 head 的 VR200 双臂实验基于 main 981a3340fbc，关闭 host-only checkpoint，使用 131,072 token 设备池、16 个重访会话及 24 个背景解码用户。两臂同节点分别占一张 GPU，各测 600 秒，第二次互换 GPU。两次输出吞吐分别为 2,996 → 3,157、3,041 → 3,133 token/s。以上是这两个独立 PR，旧组合方案已回退，不借用其结果。[PR #51059](https://github.com/sgl-project/sglang/pull/51059) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/51059/files?per_page=100)

closed PR 第二页跨过主窗下界，仍有第三页，release 首屏最新为 12 月 4 日 UTC。SGLang 与 LMSYS 的文章正文和时点以及默认分支提交仍有缺口。逐层 CTA 调整及 DeepSeek 的接口另见[硬件平台](/ai-infra-reports/2026-12-14/hardware-status/)与[模型与架构](/ai-infra-reports/2026-12-14/model-architecture-status/)。[closed PR 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [closed PR 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [release 首屏](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [SGLang 博客](https://www.sglang.io/blog) · [LMSYS 博客](https://www.lmsys.org/blog/)

## DeepInfer

closed PR 接口实返 52 条。#113 的更新时间在主窗内，原记录没有主线合入。release 接口返回零条，README 可见部分作为文章入口，独立原文和默认分支提交仍有缺口。[closed PR 返回](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [release 返回](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [文章入口](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
