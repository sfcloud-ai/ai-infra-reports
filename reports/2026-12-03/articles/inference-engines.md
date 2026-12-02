# 推理引擎每日变动：SGLang 的 DSA 分片接入 Mooncake

## vLLM

本期三项合入分别统一不等层 PP 的 CPU KV 块、修复 Qwen4Exp 的推测环对齐、增补 RTX 5090 的 FP8 MoE 配置，详细实验见各自专题。closed PR 两页各 100 条，第二页越过主窗下界，边界重复按 PR 身份去重。72 小时回看和 release、commit 未查全。官方博客已取得 archive，相关条目在索引只有日历日期及链接。[PP CPU KV](https://api.github.com/repos/vllm-project/vllm/pulls/69348/files?per_page=100) · [QSA 环](https://api.github.com/repos/vllm-project/vllm/pulls/71242/files?per_page=100) · [RTX 5090 配置](https://api.github.com/repos/vllm-project/vllm/pulls/66621/files?per_page=100) · [官方 PR 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [官方博客归档](https://vllm.ai/blog/archive)

## SGLang

SGLang #53588 于北京时间 12 月 2 日 15:05 合入。预填充的 CP 按页交错分片时，每个 rank 保存自己拥有的 DSA 页。回载有设备前缀时沿该前缀的轮转分配。纯存储命中的新链从最空的分配类别开始。存储键去掉 CP rank，使数据可读到与写入时不同的 rank。空条带也入确认队列来维持 ACK 顺序。当前只支持 Mooncake 与这条 DSA 路径，KV sharding 不与 prefetch 并用。[原 PR 与压力测试](https://github.com/sgl-project/sglang/pull/53588) · [存储键、轮转与 ACK 补丁](https://api.github.com/repos/sgl-project/sglang/pulls/53588/files?per_page=100)

作者用双 B300、四层 dummy-weight DSA 模型、prefill TP2/CP2，测试构建在卸载前把可复现的随机数据写入页。在 2,000 并发、24 个共享前缀的压力试验中，逐字节比较约 98,000 个读回页（含 KV 和 indexer），报告零不符，约半数页由不同于卸载时的 CP rank 回载。该试验核验回载数据一致性，未覆盖 DSA 的 MTP 草稿池、真实权重质量、业务吞吐或尾延迟。[测试构建与适用边界](https://github.com/sgl-project/sglang/pull/53588)

HiCache 的 GTT 启动预算是同一期的另一项合入。SGLang 的 closed PR 读四页，第四页整页早于主窗下界，第三页有逆序，还有第五页。官方博客索引已读，顶部 Ergo 来自冻结历史中已有的发布，博客正文覆盖仍不全。[HiCache GTT 补丁](https://api.github.com/repos/sgl-project/sglang/pulls/54612/files?per_page=100) · [官方 PR 第四页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=4&per_page=100&sort=updated&state=closed) · [官方博客索引](https://www.sglang.io/blog)

## DeepInfer

官方 closed PR 样本有 46 条，本期窗口内没有合入。已读取官方历史基础设施索引，技术文章正文和实测仍未查全。[DeepInfer 官方 closed PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [官方基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme)
