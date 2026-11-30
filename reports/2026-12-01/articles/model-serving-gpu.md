# 模型服务与 GPU 超配：CPU KV 淘汰换索引，LMCache 拆开借用与共享目录

## CPU KV 淘汰保持原有顺序

vLLM #69540 于北京时间 11 月 30 日 20:24 合入。它以精确有序索引管理可驱逐块，免去全量重建堆。无租约块仍优先淘汰，同一类内按 LRU 排序。另有包含保留租约的差分回放，核验的是存入与淘汰语义一致。[原 PR](https://github.com/vllm-project/vllm/pull/69540) · [补丁与回放测试](https://api.github.com/repos/vllm-project/vllm/pulls/69540/files?per_page=100)

![无活跃保留租约的同操作流 CPU 回放，200 万块与 7000 请求。最长请求结束回调从 3.008 秒缩短到 0.289 秒，策略累计 CPU 时间从 86.5 秒降到 55.5 秒](assets/cpu-kv-lru-replay.png)

作者在重新基于上游的 CPU 回放中使用 200 万块、7,000 请求，期间无活跃保留租约，记录到最长的请求结束回调从 3.008 秒降到 0.289 秒，策略累计 CPU 时间由 86.5 秒降至 55.5 秒。更早的 MI355X 服务对照报告长空闲间隔减少，观察到的吞吐变化仍落在重复运行的波动范围内。[作者的两组对照](https://github.com/vllm-project/vllm/pull/69540)

## 远端借用接口与共享目录退出

LMCache #6411 于 12 月 1 日 04:43 合入。这是拆为四部分的 GPU-direct 借用工作的第一段。新的 `p2p_gdr` L2 adapter 表达对远端 KV 块的只读借用与租约，并提供批量读接口，可经 NIXL 将借用对象从持有者的 DRAM 传到调用方注册的内存区域。当前代码没有路由选择该 adapter，其余检索、控制器与端到端接线还在后续部分。[原 PR](https://github.com/LMCache/LMCache/pull/6411) · [接口实现](https://api.github.com/repos/LMCache/LMCache/pulls/6411/files?per_page=100)

另一项 LMCache #7031 于 12 月 1 日 03:06 合入。多个节点共用一个 dynamic NIXL 存储目录时，退出节点跳过会删除同路临时文件的清理。共享模式要求开启持久化，非法组合启动时拒绝。崩溃遗留的临时文件也不再由共享目录的这条退出路径自动收集。[原 PR](https://github.com/LMCache/LMCache/pull/7031) · [退出与持久化改动](https://api.github.com/repos/LMCache/LMCache/pulls/7031/files?per_page=100)

比较同卡多模型部署时，先按各自的总参数、实际 dtype 和分片核算独立权重，再计 KV、图缓冲、工作区与抢占回载。30–80B 或 200–500B 的权重预算仍以实际驻留为准。上述证据没有测异模型同卡时的隔离与尾延迟。

## 跨仓检索范围

内存、调度、计算和数据路径各读两页，共 160 行、148 个仓库。33 行的推送时间落在主窗外。各组第二页还有下一页。定向读取的 LMCache 列表单列，仓库推送时间只作筛选线索。[内存](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-11-29T22%3A20%3A00Z..2026-11-30T22%3A20%3A00Z&sort=updated) · [调度](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-11-29T22%3A20%3A00Z..2026-11-30T22%3A20%3A00Z&sort=updated) · [计算](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-11-29T22%3A20%3A00Z..2026-11-30T22%3A20%3A00Z&sort=updated) · [数据路径](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-11-29T22%3A20%3A00Z..2026-11-30T22%3A20%3A00Z&sort=updated)
