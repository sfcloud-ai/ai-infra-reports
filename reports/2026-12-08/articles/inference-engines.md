# 推理引擎每日变动｜Mooncake PD 控制面协商

## vLLM

主窗事件分别见 [sleep 官文与 #69994](/ai-infra-reports/2026-12-08/model-serving-gpu/)、[Gemma 4 #60478](/ai-infra-reports/2026-12-08/small-model-status/)。closed PR 实读两页且第二页过主窗下界，release 只覆盖已读页面。官方博客及这篇 sleep 原文已读，默认分支 commits 没有独立查询。[closed PR 首屏](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [closed PR 第 2 页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [发布入口](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [官方博客索引](https://vllm.ai/blog/archive)

## SGLang

#53950 于北京时间 12 月 8 日 06:03 合入。route 交换 header 与 transport 版本。v1 帧头、MessagePack 消息和 blobs 转入同一 handler。混用新旧 prefill 与 decode 时可按对端能力使用旧帧，另有 header 上限回滚。Ascend、NIXL 和 Mori 保留旧协议。[原 PR 与滚动测试](https://github.com/sgl-project/sglang/pull/53950) · [协商、帧结构与 handler 补丁](https://api.github.com/repos/sgl-project/sglang/pulls/53950/files?per_page=100)

作者在 H100 1P1D、Qwen2.5-1.5B 对滚动配置和 0／1 协商做了运行验证。另在 H100 节点 CPU 的独立帧表中，以 56 个 KV 缓冲的 REGISTER 消息为例，从 24→2 帧、1238→826 字节。它描述控制面负载，整机生成吞吐须另测。[1P1D 运行与 CPU 控制面计数](https://github.com/sgl-project/sglang/pull/53950)

本期另见 [C2C 页行 #55753](/ai-infra-reports/2026-12-08/hardware-status/)、[Nemotron Decision #51364](/ai-infra-reports/2026-12-08/small-model-status/)。closed PR 读到第 3 页过下界，首屏有排序异常。releases 和 SGLang／LMSYS 文章各保留实查范围，默认分支 commits 缺独立查询。[closed PR 第 2 页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [closed PR 第 3 页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发行列表](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [SGLang 博客入口](https://www.sglang.io/blog) · [LMSYS 博客入口](https://www.lmsys.org/blog/)

## DeepInfer

closed PR 首屏见主窗下界，所读范围无主窗合入。releases 实返空，官方 README 是基础设施项目索引。独立默认分支提交和完整文章仍留覆盖缺口。[closed PR 首屏](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [release 查询](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [官方项目索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
