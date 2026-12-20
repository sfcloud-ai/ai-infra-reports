# 混合模型遭遇抢占，恢复要从哪一步开始？

对混合 Mamba 模型，只搬走注意力 KV 还不够。重启解码时，递归状态也得对应同一段历史。vLLM #75456 沿用已有的抢占触发器，把两份状态一起保存到最后一个对齐的解码边界。[PR #75456](https://github.com/vllm-project/vllm/pull/75456) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75456/files?per_page=100)

## 哪些请求会写回

启用这一模式需设 store_trigger="on_preemption"、prefix_cache_retention_interval=0、blocks_per_chunk=1。请求一直没被抢占就不写。若在预填充期间已被抢占、还没有可恢复的对齐状态，则跳过卸载。

作者在单张 H200 上运行 Qwen3.5-0.8B，每请求强制抢占一次，恢复前清掉 GPU 前缀缓存。在 8,640、16,704 和 32,832 词元处，分别写出 119.9、214.4、403.4 MiB，重载量各自与写出量相同。三档贪心输出比对均为 32/32。

![单 H200 上 Qwen3.5-0.8B 每请求强制抢占一次。8,640 和 32,832 词元时，单向卸载量分别为 119.9 和 403.4 MiB，恢复时各读回相同数据量。](assets/resume.png)

要估计超配上限，还需从显存扣除驻留权重、工作区与安全余量，逐档增加并发，记录主机带宽峰值、抢占频率、重算量、显存耗尽和首字尾延迟。恢复结果一致只回答了能否正确续算。

## 同一编号与同一前缀，风险不同

重置缓存会让 CPU 块编号从头分配，旧传输却可能还在路上。#75519 调整提交顺序，先处理延迟写入，等待相关读取，再提交本步写入。异步调度时应复测重置前后同批复用编号的情形。[PR #75519](https://github.com/vllm-project/vllm/pull/75519) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75519/files?per_page=100)

#75430 则用租约保护仍在写入的共享前缀。作者用单张 H200、Qwen3-0.6B、448 MiB CPU LRU，两请求共享 2,048 个词元。清掉 GPU 缓存后重放 4,097 个词元，按 A、X、B 顺序，命中从 0 增至 4,096 个词元；换成 X、A、B，前后都是 4,096。顺序敏感的用例不能代表平均命中率。[PR #75430](https://github.com/vllm-project/vllm/pull/75430) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75430/files?per_page=100)

## 跨仓核查

显存、调度、计算和数据通路各取两页，共 160 行、141 个仓库，25 行推送时间在主窗外。四类第二页都还有续页，推送仅作线索。数据通路见[硬件页](/ai-infra-reports/2026-12-21/hardware-status/)。

[显存一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-19T22%3A20%3A00Z..2026-12-20T22%3A20%3A00Z&sort=updated) · [显存二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-19T22%3A20%3A00Z..2026-12-20T22%3A20%3A00Z&sort=updated) · [调度一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-19T22%3A20%3A00Z..2026-12-20T22%3A20%3A00Z&sort=updated) · [调度二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-19T22%3A20%3A00Z..2026-12-20T22%3A20%3A00Z&sort=updated) · [计算一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-19T22%3A20%3A00Z..2026-12-20T22%3A20%3A00Z&sort=updated) · [计算二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-19T22%3A20%3A00Z..2026-12-20T22%3A20%3A00Z&sort=updated)
