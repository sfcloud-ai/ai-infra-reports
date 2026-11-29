# 模型服务与 GPU 超配：ROCm 恢复完整 KV，Mooncake 按 rank 本地恢复点租尾页

## ROCm 上哪些连接器能恢复 mono decode 的 KV

11 月 28 日 22:42 合入的 vLLM #68646 为 ROCm 上的 MiniMax mono decode 接入 UMBP KV。引擎要求所有连接器都能恢复该路径所需的完整标准布局 KV。MultiConnector 会逐个检查子连接器。不能保证恢复规范 KV 的连接器不满足 mono decode 的启用条件。[原 PR](https://github.com/vllm-project/vllm/pull/68646) · [能力检查与补丁](https://api.github.com/repos/vllm-project/vllm/pulls/68646/files?page=1&per_page=100)

作者用 4 张 MI350X、TP4，分别测试嵌入式和独立式 UMBP。NIAH 测试每组有 32 道题，输入各 32K token。清空 GPU 前缀缓存后重跑，作者报告 99.61% 的提示 token 由 UMBP 恢复。M3 独立式复测为 31/32，M3.1-Flash 的两种模式各轮均为 32/32。这组证据覆盖恢复率与该题集的正确率。[实验条件与结果](https://github.com/vllm-project/vllm/pull/68646)

## 尾页租约按各 rank 的本地恢复点确定

11 月 28 日 23:55 合入的 SGLang #53586 先对 TRAILING_PAGES 池做无租约探测，再根据各 rank 的本地恢复点，仅为实际读取的尾页窗口发租约。探测后若所需页已被淘汰，回退到全租约查找。该路径依赖 Mooncake 0.3.14 起提供的 `batch_probe_key`，旧版本沿用原查找；跨 rank 的交集比本地恢复点浅时，实际读到的较浅窗口可能无租约。[原 PR](https://github.com/sgl-project/sglang/pull/53586) · [补丁](https://api.github.com/repos/sgl-project/sglang/pulls/53586/files?page=1&per_page=100)

![作者在固定 8 GB store 中，缓存命中 token 从 14559232 增至 16227072，占无容量上限对照的 89.7% 和 99.9%。淘汰键从 29611 降至 896。租约按各 rank 本地恢复点确定](assets/mooncake-tail-lease.png)

作者使用 DeepSeek-V4.1-Flash、TP4/EP4、RDMA linker，跑 64 个会话、每会话 20 轮。在固定 8 GB store 条件下，报告缓存命中 token 数由 14,559,232 增至 16,227,072，分别是无容量上限对照中 16,235,264 个命中 token 的 89.7% 和 99.9%。淘汰键数从 29,611 降至 896。额外的探测和租约调用也增加了查找开销。同组每 rank 查找 P50 从 1.08 ms 增至 1.35 ms。[作者对照及查找耗时](https://github.com/sgl-project/sglang/pull/53586)

估算 30–80B 或 200–500B 模型池时，应按总参数、实际 dtype 和分片分别核算每个模型的独立权重，再计 KV、图缓冲、工作区、抢占和回载。以上实验未测异模型同卡时的资源隔离和尾延迟。

## 跨仓检索范围

内存、调度、计算和数据路径四类查询各读两页，共 159 行、153 个不同仓库。22 行所列的推送时间落在主窗外。仓库推送时间用于筛线索，选题另由对应 PR 与补丁核定。[内存](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-11-27T22%3A20%3A00Z..2026-11-28T22%3A20%3A00Z&sort=updated) · [调度](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-11-27T22%3A20%3A00Z..2026-11-28T22%3A20%3A00Z&sort=updated) · [计算](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-11-27T22%3A20%3A00Z..2026-11-28T22%3A20%3A00Z&sort=updated) · [数据路径](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-11-27T22%3A20%3A00Z..2026-11-28T22%3A20%3A00Z&sort=updated)
