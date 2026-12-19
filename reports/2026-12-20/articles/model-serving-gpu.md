# 混合缓存逐出时，哪一段前缀还能用？

混合模型的各组缓存要能从头接上同一段输入，才能省去这段预填充。即使各组都留了块，只要某一组丢了开头，就可能一个词元也复用不了。

## 先释放靠后的块

vLLM #63851 将一起释放的块按块末尾的词元位置从大到小排列。各组块长不同时，第几个块对应的上下文长度也不同。按结束位置排序，靠后的内容先进入可逐出队列，让各组更有机会留住相同的开头。分批释放的块不做全局重排。[PR #63851](https://github.com/vllm-project/vllm/pull/63851) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/63851/files?per_page=100)

![vLLM #63851 的 CPU 回归。混合注意力逐出半数块后共同命中从 0 到 64 个词元，异长块分段预填充从 0 到 96 个词元。](assets/prefix.png)

作者在 CPU 上做了两组回归。一组全注意力和两组滑窗共同使用缓存，逐出半数块后可复用 64 个词元。另一组把预填充分段，块长分别为 32 和 16，能复用 96 个词元。两例原先都没有命中。这里量的是词元数，本版没有 GPU 在线命中率或时延对照。

## 双向传输先查缓冲区

NIXL 的双向传输需要解码端把 KV 送回预填充端。启用 CPU 缓冲时，解码端通知对端之前没有把设备数据写回主机，预填充端可能挂起或读到旧值。#75323 在调度器初始化时拒绝这两个选项同时开启，未增加回写路径。[PR #75323](https://github.com/vllm-project/vllm/pull/75323) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75323/files?per_page=100)

评估显存超配时，先从每卡可用容量扣除驻留权重、工作区和安全余量，再给动态状态留预算。逐档提高并发，记录共同命中长度、逐出后的重算量、抢占、显存耗尽和首字尾延迟。需要跨端传输时，还要核对[注册区间与主机缓冲的生命周期](/ai-infra-reports/2026-12-20/inference-engines/)。

## 跨仓检索范围

四类各读两页，共 160 行、152 个仓库。22 行的推送时间在主窗外，四类均有未读第三页。排名和推送时间只用来找线索，入选按主窗内合入主线的证据判断。

[显存1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-18T22%3A20%3A00Z..2026-12-19T22%3A20%3A00Z&sort=updated) · [显存2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-18T22%3A20%3A00Z..2026-12-19T22%3A20%3A00Z&sort=updated) · [调度1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-18T22%3A20%3A00Z..2026-12-19T22%3A20%3A00Z&sort=updated) · [调度2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-18T22%3A20%3A00Z..2026-12-19T22%3A20%3A00Z&sort=updated) · [计算1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-18T22%3A20%3A00Z..2026-12-19T22%3A20%3A00Z&sort=updated) · [计算2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-18T22%3A20%3A00Z..2026-12-19T22%3A20%3A00Z&sort=updated) · [数据路径1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-18T22%3A20%3A00Z..2026-12-19T22%3A20%3A00Z&sort=updated) · [数据路径2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-18T22%3A20%3A00Z..2026-12-19T22%3A20%3A00Z&sort=updated)
