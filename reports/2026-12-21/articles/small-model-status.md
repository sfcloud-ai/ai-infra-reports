# 24 GB 的 RTX 4090 能装下权重，为什么仍会启动失败？

## 启动时先算视觉开销

vLLM #75957 为 Muse Glimmer 1.5 30B 的 NVFP4 版本补充 RTX 4090 配方。24 GB 单卡可以容纳权重，但启动阶段还会用模拟视频估算视觉编码器的占用。不限制输入时，模拟视频可达 600 帧，挤掉 KV 缓存所需的空间。合入的是部署指南，不能用它确定模型首发日期。[PR #75957](https://github.com/vllm-project/vllm/pull/75957) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75957/files?per_page=100)

## 按请求类型分配显存

纯文本服务可用 --language-model-only 跳过视觉编码器。视频示例每个提示最多接收一段视频。640 × 360 是启动时估算视觉编码器占用的尺寸提示，并不强制输入分辨率。每段最多采样 32 帧，短视频可以少于 32 帧。接入前要用实际帧数和分辨率重新测启动峰值、可用 KV 和并发上限。单条示例启动成功不能保证多路视频同时运行。

4090 通过 Marlin 走 W4A16，仅权重量化。[GB10 线性层测试](/ai-infra-reports/2026-12-21/hardware-status/)用的是另一套硬件和模型配置，不能沿用其吞吐数据。

## 对照模型如何选

[Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [对应 FP8 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8/raw/96ea0a8503cae69ab63ba4710bce595e50d2998e/README.md)列出的总参数和激活参数用途不同。按 30–80B 总参数档比较时，应先核算具体精度下的常驻权重和辅助模块，再比较相同输入、输出长度和并发下的延迟。这里没有同条件跨模型质量与成本排名。
