# GPU 没有空块时，CPU 缓存命中也可以先不锁

请求已经命中主机缓存，却迟迟拿不到 GPU 空块。此前 vLLM 每轮调度都要固定命中的缓存块，分配失败后又逐一释放。作者在一个 GB200 解码部署中观察到，一条排队请求命中约 1.15 万个数据块，固定和释放合计占 EngineCore 的 py-spy 采样约 75%。这是采样占比，不能换算成吞吐增幅。[PR #75909](https://github.com/vllm-project/vllm/pull/75909) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75909/files?per_page=100)

## 哪些命中可以等待

#75909 给调度器增加一道判断。只有全部命中键都已能从 CPU 读取，并且全注意力组即使各扣掉一个可能裁去的尾块也超过 GPU 空块数，才跳过本轮提交。请求保留队列位置，下一轮重新判断。如果分配过程可能回收空间，就不能用简单的空块计数排除它。

次级存储中的块或仍在写回的块还没有就绪，仍要提交命中，才能在等待时推进加载。[已提交加载的引用保护](https://api.github.com/repos/vllm-project/vllm/pulls/74198/files?per_page=100)解决的是加载中途遭遇驱逐的问题。

## SGLang 留住复制源

#51060 处理仅使用主机 Mamba 检查点的路径。保留源槽的请求可以让后续计算和加载在设备流上等复制。请求结束时，复制源所在的轮换跟踪槽先不归还，通常两个调度步后释放，分配或驱逐有压力时可提前处理，但不能在复制完成前重用。没有额外跟踪槽、前向流未知或使用 L3 存储、缓存链接器时，相关路径仍保留主机等待。[PR #51060](https://github.com/sgl-project/sglang/pull/51060) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/51060/files?per_page=100)

做超配压测时，应同时画出 GPU 空块、待恢复请求、暂留槽位和首字等待时间。若同一请求持续排队，减少主机工作量本身不会创造新的显存。

显存、调度、计算与数据通路各查两页，共 160 行、154 个仓库，28 行推送时间在主窗外。四组均有第三页。[显存1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-22T22%3A20%3A00Z..2026-12-23T22%3A20%3A00Z&sort=updated) · [显存2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-22T22%3A20%3A00Z..2026-12-23T22%3A20%3A00Z&sort=updated) · [调度1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-22T22%3A20%3A00Z..2026-12-23T22%3A20%3A00Z&sort=updated) · [调度2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-22T22%3A20%3A00Z..2026-12-23T22%3A20%3A00Z&sort=updated) · [计算1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-22T22%3A20%3A00Z..2026-12-23T22%3A20%3A00Z&sort=updated) · [计算2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-22T22%3A20%3A00Z..2026-12-23T22%3A20%3A00Z&sort=updated) · [数据通路](/ai-infra-reports/2026-12-24/hardware-status/)
