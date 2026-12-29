# 前沿小模型：Gemma 4 音频塔跟随引擎精度，首个请求还要测什么？

换成 float16 推理时，音频编码器内的卷积和线性层可能采用不同精度。启动时探测编码器和第一次真正收到音频请求都值得测，仅检查文本路径会遗漏问题。

## 在构造时统一精度

12 月 28 日合入的 [vLLM #77280](https://api.github.com/repos/vllm-project/vllm/pulls/77280)（6c7c55fe）涉及 Gemma 4 E2B、E4B 和 EmbeddingGemma 2。原先卷积按配置使用 BF16，替换后的线性层却跟随引擎。[新实现](https://api.github.com/repos/vllm-project/vllm/pulls/77280/files?per_page=100)让音频塔构造时就采用一致精度。

RTX 3090 上新增的两项音频回归在修复前都失败，修复后都通过。E4B 的 float16 转录示例与 BF16 一致，E2B 另有 float32 示例。test_gemma4.py 有 96 项通过、1 项失败，失败项是 CPU 张量进入 Triton，基线也失败。完整多模态 CI 和多卡路径还没验证。

## 小模型的显存预算按什么算

[Gemma 4 模型卡](https://huggingface.co/google/gemma-4-E4B-it/raw/main/README.md)中，E4B 有效规模 4.5B，含嵌入为 8B，音频编码器约 300M。E2B 的对应规模为 2.3B 和 5.1B。有效规模不能当作 MoE 的激活参数量。估算常驻显存要核对实际加载的权重及[编码器配置](https://huggingface.co/google/gemma-4-E4B-it/raw/main/config.json)。

选型时固定同一批音频，按时长分组，对照 BF16 记录转录质量、峰值显存、首请求延迟和稳态吞吐。当前结果能支持精度兼容性排查，尚不足以判断谁的单位转录成本更低。

Gemma 文档入口重定向到本次访问范围之外，改查 [Google 官方模型列表](https://huggingface.co/api/models?author=google&search=gemma&sort=lastModified&direction=-1&limit=100)、模型卡和配置。[主线合入记录](https://api.github.com/repos/vllm-project/vllm/commits?per_page=100)可核对本次修复。
