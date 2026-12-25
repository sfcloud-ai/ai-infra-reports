# Qwen3.6 的语言侧已用 FP8，视觉塔还在跑 BF16 吗？

加载 BF16 或 FP16 权重并开启在线 FP8 时，部分多模态模型过去会把视觉侧量化配置固定为空。SGLang #61143 让适配的视觉编码层也能接收配置，但需要检查张量并行切分后的形状。[合入记录](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [PR #61143](https://github.com/sgl-project/sglang/pull/61143) · [同版本补丁](https://api.github.com/repos/sgl-project/sglang/pulls/61143/files?per_page=100)

## 切分后的宽度决定能否量化

以[Qwen3.6-35B-A3B](https://huggingface.co/Qwen/Qwen3.6-35B-A3B/raw/345d467b117d1fd5eda9b879a5988de9ae5f47a7/README.md)为例，视觉 MLP 中间宽度 4,304 能被 16 整除，TP2 切分后每份 2,152 却不能。对于普通在线 FP8（不含分块 FP8 和 MXFP8），本地 K 或 N 任一维度不能被 16 整除时，该层回退到未量化路径。预量化检查点另有忽略列表与层名映射，普通在线 FP8 的处理不能直接推广到 MXFP8 或混合 NVFP4。

## 从单张图片到并发服务

作者在单张 RTX PRO 6000 Blackwell 上运行 Qwen3.6-35B-A3B，KV 使用 FP8 E4M3。单独测 27 层视觉塔，1080p、序列长 8,160、批量 1 时，每张图从 57.90 降到 50.67 毫秒。

另测完整服务，1080p 图片、最多生成 16 个词元、并发 64、192 个请求，吞吐从 8.72 增至 9.20 请求/秒。精度对照中，基线仅让视觉塔跳过在线量化，语言侧仍用 FP8。80 个 OCRBench 样本和 40 个合成 1080p 样本合计 120 例，BF16 和 FP8 视觉塔分别答对 112 和 111 个。上线前应再用实际文档、字号和图表复测，不能只比较编码速度。

## Qwen3-VL 视频跨块还要对齐位置

vLLM #75854 处理裁剪后提示编号被压紧、嵌入仍按帧交错排列的差异。续做预填充时要保持原始 M-RoPE 位置。作者报告 EVS 0.5、预算 256 时，缓存命中与未命中的输出文字相同，最大对数概率差却达到 3.624。[PR #75854](https://github.com/vllm-project/vllm/pull/75854) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75854/files?per_page=100)

另一组在 RTX PRO 5000 上用[Qwen3-VL-2B-Instruct](https://huggingface.co/api/models/Qwen/Qwen3-VL-2B-Instruct)、BF16、16 帧视频，对比保存的父版本结果与 1ba66568 的新一轮 eager 运行。作者在上下文仍一致的范围内比较前五名词元的对数概率，比较到第一个不同词元为止。在预算 256、缓存 1,184 个词元的 EVS 对照里，命中与未命中的最大差值从 3.499 降到 0。这是指定片段的数值验证，未测出速度收益。

本期按模型总参区分 35B 和 2B 两个样例。A3B 的激活量不能代替权重驻留量，部署还要预留视觉塔、缓存和工作区。[Qwen](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)目录各读一页，ModelScope 列表需要 PUT，本期只做 GET，社交渠道未核。
