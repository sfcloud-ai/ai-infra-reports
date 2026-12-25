# 稀疏注意力选前 k 个键，分界桶装满后怎么办？

LiteTopK 在预填充时把分数分桶。排在第 k 名的分数所在桶决定最后几个入选位置。旧的 BF16 内核最多暂存该桶先到的 256 个候选。如果更高分的键晚到，它可能直接落选，甚至在已选区域留下无效的负一索引。[PR #58288](https://github.com/sgl-project/sglang/pull/58288) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/58288/files?per_page=100)

## 溢出时重新读取整行

#58288 在分界桶溢出时按 16 字节向量重读整行，用两轮基数选择找到第 k 名的分数。此次改动针对 BF16，FP32 的溢出已有单独处理。测试可以刻意让同桶候选超过 256 个，把高分项放在末尾，再与完整排序逐项比对。修复的目标是选对键，不能据此推导吞吐提高。

## 预算少算的一行在哪里

DSA 的请求表已包含第零行填充，环形索引池还要留一行备用、一行接收被屏蔽的写入。旧预算少算一行。#61433 让分配和预算共用同一套行数计算，把原始键和可选的 mRoPE 位置一起核算。[PR #61433](https://github.com/sgl-project/sglang/pull/61433) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/61433/files?per_page=100)

作者给出的例子是三个请求、一个稀疏层、索引头宽 128，开启 mRoPE。预算对齐后为 51,456 字节，增加两个解码槽后为 68,608 字节。两组差额反映槽位配置变化，不能当成修复节省的显存。

## 模型发布核查

[Qwen](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)各查一页模型目录。GLM-5.4 的[默认](https://huggingface.co/zai-org/GLM-5.4/raw/e123c583d8cea643b7fec941d9b4b925a4ca4c2b/README.md) · [FP8](https://huggingface.co/zai-org/GLM-5.4-FP8/raw/8821d1de13c36c09d7eb89c3b5c95dc6d24599cd/README.md) · [BF16](https://huggingface.co/zai-org/GLM-5.4-BF16/raw/a546af7b525aac32187222e5fcff6a67ed960a08/README.md)记录最近修改均为 12 月 23 日，早于主窗。Qwen 两个公告入口读取中断，智谱博客原入口返回 404，另查了[研究页](https://www.zhipuai.cn/zh/research) · [更新文档](https://docs.z.ai/release-notes/new-released.md)。这些记录不足以排除其他渠道的发布。
