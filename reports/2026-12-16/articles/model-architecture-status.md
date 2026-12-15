# 模型与架构｜Qwen4 的 QSA 何时默认用块级 FP4 缓存？

12 月 15 日（UTC），SGLang 合入 #55684，为 Qwen4 的 QSA 增加 `fp4_e4m3_block16`。每 16 个 E2M1 值共用一个 E4M3 缩放因子，没有全局缩放。预填充可直接读取打包数据，SM100 的稀疏解码可原生读取 FP4。即便用 BF16 存储，Qwen4 的 K/V 也会经过 FP4 量化再还原，以匹配数值路径。[PR #55684](https://github.com/sgl-project/sglang/pull/55684) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55684/files?per_page=100)

## 默认选择有前提

在 Blackwell 上，检查点没有指定 KV 配方，且未启用上下文并行、megakernel、预填充与解码分离或主机 KV 分层时，才适用上述默认选择。作者的 B300 TP2 启动验证合用了多份补丁。评估分层缓存时应读回实际格式，逐页比对缩放因子和回迁前后的解码结果。[vLLM 的 HiSparse 实验](/ai-infra-reports/2026-12-16/model-serving-gpu/)不能替代 SGLang 的兼容验证。

## 模型目录与官文

Qwen4-35B-A3B 模型卡列主干 35B、激活 3B，另列 20B n-gram 嵌入及 2B MTP。容量规划应把各部分分开计入。DeepSeek 1214 已在上期报道。Qwen、DeepSeek、GLM 权重目录首屏最新修改均早于主窗，修改时间不能确认首发时间。[Qwen4 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [GLM 目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)

Qwen 英文接口返回 42 篇，范围限于该目录。GLM 博客返回 404，智谱研究页及版本说明均可读，原入口仍有缺口。[英文目录](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai) · [GLM 博客](https://z.ai/blog) · [智谱研究](https://www.zhipuai.cn/zh/research) · [版本说明](https://docs.z.ai/release-notes/new-released.md)
