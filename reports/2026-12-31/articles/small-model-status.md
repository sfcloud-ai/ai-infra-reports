# 前沿小模型：PaddleOCR-VL 省去占位串分词，整次识别快多少？

处理器缓存未命中时，PaddleOCR-VL 先把临时图像占位串切成词元，随后丢掉这些编号。真正要用的是像素和图像网格，用户提示另行展开。vLLM 于 12 月 30 日 16:27 UTC 合入 [#78897](https://api.github.com/repos/vllm-project/vllm/pulls/78897)（cad5c0c7），[原生处理器](https://api.github.com/repos/vllm-project/vllm/pulls/78897/files?per_page=100) 跳过这次临时分词，保留真实提示，远程处理器仍走旧路径。

## 首词和整次请求相差多少

单张 A10，PaddleOCR-VL-1.8，BF16、TP1，上下文上限 4096，关闭前缀和多模态处理器缓存。每轮自然 OCR 用 256 个裁片，对照原实现和补丁，按八轮配对的平均时延降幅取中位数。

- 并发 1 时，首词下降 2.96%，端到端下降 1.48%。
- 并发 8 时，首词下降 5.23%，端到端下降 0.81%。

另在并发 1 时核对 512 个 OmniDocBench 裁片，两版转录完全一致。这只能说明此次改动保留了样本输出，不能说明识别质量提高。外链日志未逐轮核全。

## 按整页核算成本

[模型卡](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/raw/main/README.md) 标称 0.9B，[权重记录](https://huggingface.co/api/models/PaddlePaddle/PaddleOCR-VL-1.8) 列出 958,588,736 个 BF16 参数，文件为 1,917,255,968 字节。单次激活参数未另行核定。[配置](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/raw/main/config.json) 为 18 层、16 个查询头和 2 个 KV 头。部署还要计入激活、缓存和版面分析。建议按每页裁片数分组，分开计量排队、版面分析和识别，复核表格与多图质量，再比较每页耗时和显存峰值。

Gemma 文档 跳转后的新站未核读，补查的 [Google 模型列表](https://huggingface.co/api/models?author=google&search=gemma&sort=lastModified&direction=-1&limit=100) 首项修改于 11 月 3 日。该范围不足以评定最新榜首。
