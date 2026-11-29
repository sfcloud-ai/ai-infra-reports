# 模型与架构：三家官方权重目录的主窗状态

三家官方 Hugging Face 作者目录均按修改时间倒序读取首屏 100 条，最早返回的记录均越过主窗下界。已读条目中，GLM、DeepSeek 和 Qwen 都没有主窗内创建或修改记录。目录数据可核对返回范围内的权重记录时间。[GLM 目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified)

DeepSeek 官方新闻页连接重置。GLM 博客、release notes 与智谱研究页都未取得正文。Qwen 英文文章接口与 Research 页面也连接重置。结果只覆盖实际查到的目录和这几次访问，厂商通过其他渠道发布的模型、权重或技术报告没有得到核验。

本期另核到 vLLM 的 MiniCPM5 推理适配，具体运行条件见小模型页。补丁的合入时间可追溯。权重是否已公开、模型卡中的规格和模型质量仍各需相应证据。[MiniCPM5 PR](https://github.com/vllm-project/vllm/pull/69127)
