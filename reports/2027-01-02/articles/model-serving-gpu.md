# 新请求读对了，为什么下次复用却会拿到错误的 KV？

## 被覆盖的是留给下一次的副本

请求 X 完成或被抢占后，写回任务可能还在读取它的 GPU 块。如果分配器把块交给请求 Y，计算流即使在等待，NIXL 仍可独立写入。结果是 Y 拿到了正确的数据，后台却把 Y 的内容存到了 X 的键下。

作者在两张 A100 上用 MultiConnector 同时接入原生卸载和 NIXL，没有人为注入延迟。相同提示命中 1,024 个 CPU 缓存词元后，贪心生成的首个词元编号由 424 变成 309。vLLM #78797 把对端写入的目标块与待写回任务的源块逐一对照，只等待读取冲突块的任务。在多秩 Push 中，一次注册可能允许对端写入多个秩。各解码秩等待本地冲突读取结束后，再经 CPU 进程组同步，没有本地复制的秩也参加。[PR #78797](https://github.com/vllm-project/vllm/pull/78797) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/78797/files?per_page=100)

## 同步代价要看哪一步？

另一次测量用三张 A100 SXM4 40GB 跑 Qwen3-0.6B，TP1 预填充、TP2 解码。每个秩强制复用 64 块中的 62 块。作者比较 8c0848cdc4 和父提交 3a5cc38a7b，40 组配对中，派发 Y 的解码步耗时增量中位数为 5.55 毫秒。这个数只描述刻意制造高冲突的派发步，不能摊到所有请求上。

## 扩散模型换入时，先算有多少传输会阻塞计算

SGLang #63789 给自动驻留规划增加锁页主机快照，保留主机副本后，组件退出时可以省去设备回写。逐层预取则只计入计算未能遮盖的传输时间。作者在 RTX PRO 6000 Blackwell 上的限显存对照还包含后续 P8 启动校准，不能单独归功于这次合入。[PR #63789](https://github.com/sgl-project/sglang/pull/63789) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/63789/files?per_page=100)

多模型混部应分别预算权重、活动张量、锁页主存与并行传输缓冲，再用同时抢占检查隔离、回载尾延迟和显存耗尽后的恢复。跨仓检索见[显存第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-31T22%3A20%3A00Z..2027-01-01T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-31T22%3A20%3A00Z..2027-01-01T22%3A20%3A00Z&sort=updated) · [调度第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-31T22%3A20%3A00Z..2027-01-01T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-31T22%3A20%3A00Z..2027-01-01T22%3A20%3A00Z&sort=updated)。
