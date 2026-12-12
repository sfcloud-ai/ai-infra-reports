# 模型服务与 GPU 超配｜XPU 在预热后提交 KV 页，PD 等待跟随传输终态

## XPU 在图捕获后按实际余量分配 KV

vLLM #65280 合入 Intel XPU 的可扩展 KV 缓存。启动时先用虚拟内存管理保留地址范围，图捕获和预热之后再按可用显存提交物理页。SYCL VMM 和张量封装经 XPU C++ 算子处理。该路径默认关闭，需显式传入 **--enable-extensible-kv-cache**，作者指出 oneCCL 的内存开销仍待处理。[PR #65280](https://github.com/vllm-project/vllm/pull/65280) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/65280/files?per_page=100)

作者的容量对照将最大模型长度固定为 8,192，基线使用显存利用率 0.92。CRI（160 GiB）运行 Qwen3-30B-A3B、TP2，KV token 容量从 2,316,800 增至 2,682,880（+15.8%）。B70（32 GiB）和 B60（24 GiB）均运行 Qwen3-8B、TP4，容量分别从 638,144 降至 591,872（−7.2%）及从 435,392 降至 362,496（−16.7%）。作者列出的开销包括 oneCCL IPC 句柄缓存、rank 0 的 stream pool 以及更大的实测瞬时显存预留。增减均按作者的特定设备和配置理解。

![XPU 先预留地址，在图捕获与预热后提交物理 KV 页，默认关闭。SGLang PD 搬页时轮询传输，成功或协议失败都会结束等待。](assets/kv-page-lifecycle.png)

## PD 解耦页移动等待移除单独的致命期限

SGLang #56839 的场景是统一内存池已经满了，新分配需要移动仍由网络传输持有的 KV 行。等待器继续轮询传输并维持心跳。传输成功或按自身协议超时失败，均可让这次等待结束，失败请求按协议处理；共用布局的 ranks 仍通过一个完成标记同步退出。旧等待器默认的 690 秒致命期限已移除。作者报告 21 个 CPU 单测通过，其中模拟在 1,000 秒后到达的接收；该 PR 未做 GPU 服务测试。[PR #56839](https://github.com/sgl-project/sglang/pull/56839) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/56839/files?per_page=100)

### 跨仓发现的读取范围

显存、调度、计算和数据通路各读两页，共 160 行、150 个不同仓库，其中 24 行返回的 pushed_at 在窗外，四类均仍有第三页。搜索结果用于定位线索。上述工程验证未覆盖同卡多实例 SLA、服务吞吐或超配隔离。[显存首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-10T22%3A20%3A00Z..2026-12-11T22%3A20%3A00Z&sort=updated) · [显存第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-10T22%3A20%3A00Z..2026-12-11T22%3A20%3A00Z&sort=updated) · [调度首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-10T22%3A20%3A00Z..2026-12-11T22%3A20%3A00Z&sort=updated) · [调度第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-10T22%3A20%3A00Z..2026-12-11T22%3A20%3A00Z&sort=updated)
