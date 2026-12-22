# Nemotron Shortcut 的索引键减半，完整 KV 能省多少？

Nemotron Shortcut 的稀疏注意力先用索引器选出前 K 个键。vLLM #74891 在 #74061 的精度映射基础上加入 FP8 E4M3。将 sdsa_indexer_dtype 设为 fp8 可用于索引键和查询；设为 auto 时也能识别 fp8 和 fp8_e4m3 两种 KV 缓存设置。[合入列表与正文](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [PR #74891](https://github.com/vllm-project/vllm/pull/74891)

## 容量账只算发生变化的部分

一个 128 元素的索引键，BF16 用 256 字节，FP8 用 128 字节。假设常驻一百万个这样的键，单算元素就能省 128 MB。其余 KV、量化元数据、对齐开销和权重仍要另计，不能把整池容量直接乘二。

作者引用的 #71065 长提示对照早于变基。要评估当前实现，先以 BF16 为参照检查长上下文选键重合度，再用相同任务测输出质量和峰值显存。

## 模型发布核查

[Qwen](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)模型目录各读一页。[GLM-5.3-Flash 模型卡](https://huggingface.co/zai-org/GLM-5.3-Flash/raw/46a050bec13002ad29ee795c16e61cf4fa3c4a9c/README.md)列总参数 320B、激活 18B。卡片修改和组织代码推送不能单独证明权重首发。多家官网和备用入口读取中断，不能据此排除新公告。
