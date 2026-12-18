# 推理引擎｜Dynamo 拆出响应处理，HiCache 记录实际复用量

## Dynamo

Dynamo 1.8.0 保留进程内后端，同时提供独立的 Rust 辅助容器，通过版本化 gRPC 接口连接推理引擎。流式响应可以分散到多个 CPU 核心，两个容器也能分别记录日志和执行健康检查。[NVIDIA 技术原文](https://developer.nvidia.com/blog/run-any-inference-engine-in-its-own-container-with-a-more-modular-dynamo/) · [文章目录](https://developer.nvidia.com/blog/)

作者在 GB200 NVL72 上用 DeepSeek-V4.1 Flash 跑 AgentX，高并发下辅助容器比进程内后端多交付 20% 的词元。文章还列出无 GPU 的模拟负载，两组结果不能合并。评估迁移时应固定 CPU 核数、流式返回粒度和 GPU 执行条件，分别测量引擎生成与客户端收取的时间。多模态支持也需逐引擎核实。

## vLLM

请求结束时，[PR #70835](https://github.com/vllm-project/vllm/pull/70835) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/70835/files?per_page=100) 补写仍可复制的检查点。[单卡恢复测试](/ai-infra-reports/2026-12-19/model-serving-gpu/)统计的是清空 GPU 缓存后的 CPU 命中。[PR #74647](https://github.com/vllm-project/vllm/pull/74647) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74647/files?per_page=100) 则减少草稿模型打开的权重文件，影响的是启动阶段。

[关闭 PR 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发行首页](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20)中，第二页顺序不单调，第三页读到主窗下界之前。发行首页未见窗内发布，默认分支提交未独立查全。本期 PR 按主线合入时间登记，是否进入发行版需另核。

## SGLang

HiCache 在决定预填充准入时增加跟踪事件。作者的 CPU 示例中，存储命中 8 个词元，设备接纳的前缀共 6 个，其中 4 个由存储提供。记录中的 device_capacity 表示设备容量限制了复用。若只统计存储贡献，应取 4，不能把全部命中或整个设备前缀都算进去。示例没有测 GPU 端到端收益。[PR #54682](https://github.com/sgl-project/sglang/pull/54682) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/54682/files?per_page=100)

[关闭 PR 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发行首页](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20)已读到主窗下界之前。发行首页未见窗内发布，默认分支提交未查全。[SGLang 博客](https://www.sglang.io/blog) · [LMSYS 博客](https://www.lmsys.org/blog/)仅核到可见目录。

## DeepInfer

[关闭 PR 首屏](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed)中的 #411、#113 和 #182 均无合入时间。[技术索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)只查到 README，链接未逐篇核实。独立发行和提交记录仍有缺口，不能据此判断项目没有更新。
