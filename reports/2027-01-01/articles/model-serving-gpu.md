# 缓存命中 224 个词元，为什么只能从第 128 个继续？

## 先找能恢复的状态，再算命中长度

注意力缓存只命中半块，前半块仍可利用。Mamba 的一个块却只存块尾状态。若另一组缓存缺少一个较小的块，旧逻辑可能在命中 224 个词元时载入第 256 个词元之后的状态，导致第 225 至 256 个词元被重复处理。

vLLM #79134 将 Mamba 命中位置向下对齐到已有状态的边界。在这个例子里，命中和恢复位置都退到 128。注意力组仍可复用局部块。[PR #79134](https://github.com/vllm-project/vllm/pull/79134) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/79134/files?per_page=100)

作者在 WSL2、RTX 3080 Laptop 上用 LFM3-1.7B 和 OffloadingConnector 测了 22 个贪心生成提示。这组数据来自最后一次变基之前的主线 5103eda821 及其应用相同修复后的版本。每条先冷跑，再用短提示淘汰部分缓存后重跑。请求之间用 reset_prefix_cache() 清空 GPU 前缀缓存，CPU 层容量特意设到能触发部分淘汰。与冷跑答案不同的从 15 条降至 6 条。无淘汰对照的命中和状态都在 256，仍有 7 条不同。因此答案差异没有清零，这个计数也不能当成错误率。后来在 a13e7636ad 和 44b05a9da7 上重跑的是单独的复现脚本，未重测整组提示。

## 短提示跨过边界后，补齐下一轮需要的窗口

短提示可能到解码时才跨过首个可复用边界。#78273 在按计算写回的请求结束时，复查已确认、已哈希且可卸载前缀的最后对齐边界，跳过提示阶段已提交的页。任何源页缺失或已被重新分配，就放弃该解码窗口。作者复现时设 offload_prompt_only=false、prefix_cache_retention_interval=0。[PR #78273](https://github.com/vllm-project/vllm/pull/78273) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/78273/files?per_page=100)

## 直接写文件系统也可按抢占触发

#79158 让 FSOffloadingSpec 接受 on_preemption，按块筛选并去重写入键。CPU 卸载和分层路径此前已支持该触发方式。多模型共卡仍需分别核算权重与运行状态，压测同时抢占时的写入突发、回载尾延迟、模型隔离和显存耗尽后的恢复。[PR #79158](https://github.com/vllm-project/vllm/pull/79158) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/79158/files?per_page=100)

跨仓检索见[显存第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-30T22%3A20%3A00Z..2026-12-31T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-30T22%3A20%3A00Z..2026-12-31T22%3A20%3A00Z&sort=updated) · [调度第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-30T22%3A20%3A00Z..2026-12-31T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-30T22%3A20%3A00Z..2026-12-31T22%3A20%3A00Z&sort=updated)。
