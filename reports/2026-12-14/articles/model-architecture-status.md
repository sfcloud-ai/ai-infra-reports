# 模型与架构｜DeepSeek-V4 的低压缩比路径开放插件接口

## 接口把投影和融合写入交给可选插件

SGLang #56899 在 DeepseekV4AttnBackend 上加入可选 compressor_ops，缺省为 None。后端保留跳过判定和回退，各 rank 须选择相同操作。project 可返回空值使用原投影。针对组合 index-K 路径，融合方法可以写完两份缓存再返回成功，或在写入前返回失败，让原流程同时写两份缓存。插件写入限 decode 和静态 target-verify，extend offsets 与分离 index-K 不走该插件写入。[PR #56899](https://github.com/sgl-project/sglang/pull/56899) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/56899/files?per_page=100)

## 较早插件实现和主仓接口分开核对

SGL NVIDIA mega #165 属另一仓库，列出 GB300 上 DeepSeek-V4.1-Flash 的投影、融合写入及其他低延迟优化，依赖上述接口。插件 PR 记录一组重构前快照 3c40bec 的作者测量。DeepSeek-V4.1-Flash 在 8 张 GB300、TP8+EP2、DSpark block 5、并发 1 下，TPOT 中位数为 0.64 ms，实际接受长度 3.51，仅跑一次且未记录匹配的 native 基线。该插件快照的结果不能归给本次主仓接口；PR 还列出了当时未完成的匹配对照。[插件 PR 原文](https://api.github.com/repos/sgl-project/sgl-nvidia-mega/pulls/165) · [插件补丁](https://api.github.com/repos/sgl-project/sgl-nvidia-mega/pulls/165/files?per_page=100)

Qwen、DeepSeek 与智谱官方模型目录各读首屏，修改时间与公告时间分列。智谱博客实取 404，另两处官方替代入口读取成功，原缺口仍在。[Qwen 模型目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 文章](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai) · [DeepSeek 模型目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 文章](https://www.deepseek.com/news/) · [DeepSeek 基础设施](https://api.github.com/repos/deepseek-ai/open-infra-index/readme) · [智谱模型目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱博客 404](https://z.ai/blog) · [智谱研究](https://www.zhipuai.cn/zh/research) · [智谱发布说明](https://docs.z.ai/release-notes/new-released.md)
