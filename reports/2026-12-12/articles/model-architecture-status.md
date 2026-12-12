# 模型与架构｜Amazon Ergo 怎样接入 SGLang

## 从模型结构到服务协议

SGLang #54692 合入 Amazon Ergo 的核心推理适配。模型实现混合局部与全局注意力、FP32 残差混合，以及带逐专家输出归一化的非门控 ReLU² 专家。PR 列出 MXFP4、MXFP8 和 BF16 检查点路径，默认配置含 DeepGEMM、专家并行的 DeepEP v2 和 BF16 DSpark 草稿 KV。适配还按 CONTROL token 组织提示和解析流式输出。带工具 ID 的完整结果须与调用一一对应，再按调用顺序统一排列。[PR #54692](https://github.com/sgl-project/sglang/pull/54692) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/54692/files?per_page=100)

PR 正文的验证记录列出 13 套受影响的既有 CPU 测试、871 项通过、778 个子测试和 6 个预期失败，另列 37 项协议检查。正文列出的 diff 末端为 3999d0f，本期留存的合入 head 是 b094a149。量化与布局的部分 CPU 检查使用了设备端变换桩，GPU 内核与分布式传输仍需单独验证。本期事件时间取 SGLang 合入记录，权重首发与服务吞吐仍待各自证据。

## DeepSeek、Qwen 与智谱的官方范围

分别核过三个官方 Hugging Face 账户的模型目录首屏，各 50 条。返回字段 lastModified 表示修改时间。另核 Qwen 官方文章 API 的 42 条返回，以及 DeepSeek 官方文章和基础设施索引。智谱博客返回 404，智谱研究和发布说明是独立替代入口，原博客缺口保留。[Qwen 模型目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 官方文章](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai) · [DeepSeek 模型目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 官方文章](https://www.deepseek.com/news/) · [DeepSeek 基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme) · [智谱模型目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱博客（原请求 404）](https://z.ai/blog) · [智谱研究](https://www.zhipuai.cn/zh/research) · [发布说明](https://docs.z.ai/release-notes/new-released.md)
