# 模型与架构：Gemma-4 给 DFlash 恢复词表与嵌入尺度

## 复制词表与草稿侧嵌入

SGLang #52081 于北京时间 12 月 3 日 18:57 合入。Gemma-4 的输出头与输入嵌入绑定，每个 TP rank 持有整份词表。DFlash 的候选选择遇到这类输出头时走本地全词表 Top-K，分片词表仍使用原通信路径。Gemma-4 文本及多模态类另提供倒数缩放，让用目标嵌入的草稿恢复训练时的原始尺度。[原 PR 与模型条件](https://github.com/sgl-project/sglang/pull/52081) · [词表、缩放和回归用例](https://api.github.com/repos/sgl-project/sglang/pulls/52081/files?per_page=100)

作者使用 H200 TP2、Gemma-4-31B-it FP8、FP8 KV 与指定 RedHatAI 草稿。FA3 草稿注意力报告接受长度 4.42–4.45，FA4 为 4.36–4.40。GSM8K 是 1,319 题、5-shot、greedy，本次范围用于验证指定组合。另一 PR 的吞吐测试不能用于此项，不同 checkpoint 或跨实例共享权重还需单独验证。[作者对照范围](https://github.com/sgl-project/sglang/pull/52081)

## 官方权重与文章入口

GLM、DeepSeek、Qwen 的 Hugging Face 权重目录已读页按更新时间跨过主窗边界。Qwen 官方英文 API 实返 41 篇正文，41 篇内嵌 HTML 的发布时间最晚为 9 月 20 日 12:00 UTC。API 条目日期最晚为 11 月 16 日 02:00 UTC。两者均早于主窗。DeepSeek 官站已见最新条目为 9 月 10 日。GLM 主博客返回 404，已读其研究页及更新记录，更新记录最新列 8 月 26 日，博客覆盖仍有缺口。组织活动样本与文章和权重的发布时间各自核对。[GLM 权重目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [DeepSeek 权重目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [Qwen 权重目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [Qwen 官方英文文章 API](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai) · [DeepSeek 官站](https://www.deepseek.com/news/) · [GLM 更新记录](https://docs.z.ai/release-notes/new-released.md) · [GLM 研究页](https://www.zhipuai.cn/zh/research)
