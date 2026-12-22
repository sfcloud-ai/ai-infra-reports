# 抢占写回移到后台，为什么还有请求停四秒？

vLLM #76091 改变了调度器等写回的时机。启用 on_preemption 时，暂时不用的 KV 块可以在后台写回，其他请求继续计算。要复用仍在写回的块，仍须先等传输完成。[PR #76091](https://github.com/vllm-project/vllm/pull/76091) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/76091/files?per_page=100)

## 把全体请求和被抢占请求分开看

作者在 A800 80GB PCIe 上运行 Qwen2.5-7B-Instruct BF16，限制可用块数、启用前缀缓存。24 个请求突发到达，每个约 4K 合成输入，贪心生成 512 个词元。对照采用 main 628f5ce85b 与 d7d95be55d，未测最终合入版本 bed9e0cf。每组交错测试三次，共六次，分别取中位数。预填充后全体请求的流式输出间隔 p99.9 缩短约 19.8%，中位数仍是 14.76 毫秒，输出吞吐从 650.89 变为 652.07 词元/秒。

![作者在 A800 上做 24 路在线突发对照，每组交错三次取中位数，预填充后流式 ITL p99.9 从 36.36 降到 29.15 毫秒，被抢占请求最长恢复停顿仍约 4 秒。](assets/latency.png)

被抢占请求最长仍要等约四秒才恢复。评估超配时，应按请求记录抢占次数、恢复时间与重算量，再看整体吞吐。仅凭全体输出间隔的改善，无法判断还能多接多少会话。

## 先算清要留的块，再决定回收多少

vLLM #75724 让准入和异步加载按同一口径预留空间，把完整序列、首个解码步、推测和前瞻需求放在最大长度内核算。健康检查还能返回 200 时，队列也可能停止推进，监控应同时检查等待时长与实际生成进度。[PR #75724](https://github.com/vllm-project/vllm/pull/75724) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75724/files?per_page=100)

SGLang #60529 在 HostPoolGroup 申请主机槽位时先扣掉空位。例如要 100 个、已有 60 个空位，按缺口只需回收 40 个。若总空位充足却分配失败，仍可按完整需求回收。缓存命中率变化要另测。[PR #60529](https://github.com/sgl-project/sglang/pull/60529) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/60529/files?per_page=100)

显存、调度、计算和数据通路各查两页，共 160 行、148 个仓库，29 行推送时间在主窗外，四组均有后续页。[检索34](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-21T22%3A20%3A00Z..2026-12-22T22%3A20%3A00Z&sort=updated) · [检索35](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-21T22%3A20%3A00Z..2026-12-22T22%3A20%3A00Z&sort=updated) · [检索36](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-21T22%3A20%3A00Z..2026-12-22T22%3A20%3A00Z&sort=updated) · [检索37](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-21T22%3A20%3A00Z..2026-12-22T22%3A20%3A00Z&sort=updated) · [检索38](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-21T22%3A20%3A00Z..2026-12-22T22%3A20%3A00Z&sort=updated) · [检索39](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-21T22%3A20%3A00Z..2026-12-22T22%3A20%3A00Z&sort=updated) · [数据通路检索](/ai-infra-reports/2026-12-23/hardware-status/)
