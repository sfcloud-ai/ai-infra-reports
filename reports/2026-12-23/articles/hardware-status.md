# GB10 上的 Qwen3.8 解码，128 行与 129 行走不同内核

在 GB10（SM121）上，Qwen3.8 的打包解码能否使用 KDA，要看每个张量并行分片实际持有多少查询头与 KV 头。SGLang #56782 允许每个分片有一或两个 KV 头，每个 KV 头对应至多 16 个查询头，分组必须完整。TP4 的 6Q/1KV 和 TP8 的 3Q/1KV 都满足这一项。[PR #56782](https://github.com/sgl-project/sglang/pull/56782) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/56782/files?per_page=100)

## 头数合适，行数仍可能超限

作者在 CPU 上模拟 SM121 设备属性和内核启动，用 BF16、头维 256、每序列一个查询，对比含 #55679 的 7b45c74430 与 b9dd5d21ef。TP4 的 128 行输入选中 KDA，129 行和 160 行则走可变长回退路径，优先尝试 FA2，不可用时再用随附的 FA4 CuTe 实现。ROCm 仍走 Triton。

要验证实际收益，应固定包含 #55679 的基线，在同一组 GB10 上用相同上下文和输入分布复测 TP4，并保留 160 行回退组。分别记录每步耗时、吞吐和输出一致性。现有分派记录无法给出速度差。

## 数据通路检索

本期读取了[数据通路第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-21T22%3A20%3A00Z..2026-12-22T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-21T22%3A20%3A00Z..2026-12-22T22%3A20%3A00Z&sort=updated)，仍有续页。[NVIDIA 技术博客](https://developer.nvidia.com/blog/)仅核对所取页面。另见[RTX PRO 5000 上的单卡验证](/ai-infra-reports/2026-12-23/small-model-status/)，其结果不能代替 GB10 测量。
