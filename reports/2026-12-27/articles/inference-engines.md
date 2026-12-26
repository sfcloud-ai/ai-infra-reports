# vLLM 拆分 FA2 混合批次，LoRA 换权重可隔离前缀缓存

## vLLM

#58013 把预填充和解码拆成两次 FlashAttention 2 调用，让解码走单查询路径。只有单查询解码排在前面且两部分都非空时才拆分。验证请求排在最前时不走此路径，FA3、FA4 和 DCP 也不在改动范围。作者使用单张 A800 80GB PCIe、torch 2.13.0+cu130 和 FLASH_ATTN，对比 3df4ae153。Llama-3.1-8B-Instruct 输入 1,024、输出 256 词元，离线使用 1,000 个随机提示，两组交替各跑三次，总吞吐均值从 9,005 升至 9,922 词元/秒。在线另用 600 个随机提示，输入和输出长度仍为 1,024 和 256，按泊松过程到达，两轮交替取均值。每秒 6 个请求时，P99 词元间隔从 245.5 降至 168.6 毫秒。输出吞吐受请求到达率限制，保持不变。[PR #58013](https://github.com/vllm-project/vllm/pull/58013) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/58013/files?per_page=100)

两组注意力后端测试均有 51 项通过、60 项失败。作者将失败归因于 SM80 上的 Triton 参考路径不支持 FP8 KV。

同名同路径原地换 LoRA 权重时，旧 KV 可能被新请求误用。#77789 允许调用方提供版本作为前缀缓存键的一部分。服务更新权重时要同步更新版本，正在运行的请求不会自动抢占或重建键。[PR #77789](https://github.com/vllm-project/vllm/pull/77789) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/77789/files?per_page=100)

## SGLang

主线合入见[滑动窗口续点](/ai-infra-reports/2026-12-27/model-architecture-status/)和[长上下文解码](/ai-infra-reports/2026-12-27/hardware-status/)。已刊的 1.0.1 仅作 168 小时回看。GitHub Release 发布时间为 12 月 22 日 05:08:06 UTC。注释标签时间为 12 月 19 日 00:26:50 UTC，PyPI 六个安装包同日 03:00:24.560122 至 03:00:47.984264 UTC 上传，两者均早于回看下界。不能据此把本期主线改动算入该版本。[发布记录](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [标签对象](https://api.github.com/repos/sgl-project/sglang/git/tags/a9f9d96338be7c09a8ceedd11864dd7ccbd37246) · [安装包](https://pypi.org/pypi/sglang/1.0.1/json)

## DeepInfer

已关闭 PR 列表返回 53 条，最新更新时间为 12 月 18 日。仓库说明仅作项目背景，独立技术文章和默认分支提交仍未查全，无法判断整个项目在主窗内的更新情况。[已关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [仓库说明](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
