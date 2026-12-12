# 模型与架构｜Gated DeltaNet 把循环状态回放接进推测解码

## 从逐草稿写入改为按检查点回放

vLLM #69180 扩展 Gated DeltaNet 的 ReplaySSM。启用 --use-replayssm 且配置 drafter 时，验证内核从检查点状态重放一段短历史，避免为每个草稿 token 写一份循环状态。补丁还调整验证和卷积更新的启动预热，并在大请求数场景改变 kernel launch 网格。此路径不支持流水线并行。对共享或容量评估，应把循环状态及回放临时量和注意力层的 KV 分列。[PR #69180](https://github.com/vllm-project/vllm/pull/69180) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69180/files?per_page=100)

作者列有 H200 和 B200 的逐层 MTP3 内核比较，也有采用不同测试提交的 H200 端到端对照。FP32 状态的大批量分支另有请求数、value head 行数和每步 token 条件。对照需要固定精度、batch 和推测配置，逐层时间不能直接当作在线吞吐。

PR 另比较前缀命中与完全重算。FP32 状态、greedy 的 4 次试验中，续请求使用 4,605–4,866 token 的原提示，加上之前生成的 3,200 token。取后续 256 个 token，与完全重算一致的数量在 MTP3 的 main 组为 7–256，PR 开回放为 7–72；DFlash7 的 main 组为 256，PR 开回放为 39–256。同一 PR 关掉 --use-replayssm 的 DFlash7 对照为 256。该样本表明前缀复用的输出可以与完全重算不同，结论限于这些对照。

## 官方模型与文章的核查范围

本期核查了 Qwen、DeepSeek 和智谱三家官方模型目录的首屏，各 50 条；lastModified 仅表示目录记录的修改时间。Qwen 文章 API 返回 42 条。DeepSeek 读取了官方文章与基础设施索引。智谱博客实际返回 404，另两个官方入口读取成功，原博客缺口仍保留。[Qwen 模型目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 文章](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai) · [DeepSeek 模型目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 文章](https://www.deepseek.com/news/) · [DeepSeek 基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme) · [智谱模型目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱博客原请求 404](https://z.ai/blog) · [智谱研究](https://www.zhipuai.cn/zh/research) · [发布说明](https://docs.z.ai/release-notes/new-released.md)
