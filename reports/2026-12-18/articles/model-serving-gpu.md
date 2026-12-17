# GPU 服务｜GB10 加快 KV 传输，Engram 分片减少静态表副本

## GB10 把同一片内存注册给 GPU 和网卡

vLLM 在集成 GPU 上增加可选参数 --kv-cache-host-pinned。它让 GPU 和 RDMA 网卡注册同一段透明大页映射。GB10 的 CPU 和 GPU 共用物理内存，这样做可以绕开原来传输路径中的中转复制。这里改变的是 KV 的分配和注册方式，没有把冷块逐出到另一个 CPU 缓存层。该选项与休眠模式不兼容，也不适用于有独立显存的 GH200 和 GB200。[PR #60843](https://github.com/vllm-project/vllm/pull/60843) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/60843/files?per_page=100)

作者用同一对独占 DGX Spark，经 ConnectX-7 RoCE 互连，Dynamo 分离预填充和解码，运行 Qwen3.8-27B NVFP4、FP8 KV 和 MTP k=3。作者报告 NIXL 传输加快 12 至 16 倍。每个请求只在交接时省一次时间，解码却要为每个词元付出读缓存的成本。

| 负载 | 首词等待变化 | 输出吞吐变化 |
| --- | ---: | ---: |
| 2K 输入、输出 256，并发 32 | −93% | +76% |
| 240K 输入、输出 256，并发 1 | −4% | +4% |
| 128K 共享前缀、输出 2,048，并发 32 | −61% | +4% |

首行使用 SPEED-Bench，交替顺序各测两次取平均，词元间隔由 62.0 增至 123.1 毫秒。后两行的原设备内存组各只有一次测量。240K 场景的词元间隔从 47.3 增到 52.8 毫秒。共享前缀长输出场景中，整请求耗时反而从 388.6 增到 417.3 秒。部署前应按输出长度分组，再核对锁页上限、主存余量、抢占后恢复和多实例尾延迟。

## Engram 分的是不可变表

SGLang 通过 Mooncake 提供本地和远程查表。分组大小按存储主机数计算。四台主机各持一份完整表时，RDMA 基线每台分配 47.69 GiB。两台一组降到 23.84 GiB，四台同组只需 11.92 GiB。约 75% 的降幅只适用于这张表，动态 KV、模型计算和查询工作区仍需单列。[PR #47673](https://github.com/sgl-project/sglang/pull/47673) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/47673/files?per_page=100)

作者使用 SGLang 9b5585c3d2 和 Mooncake 54adbc0918，四台主机共 16 张 L20Y，运行 Qwen3.8-Flash-Next-FP8，一层 PLE、16 个哈希头。三个预填充引擎和一个解码引擎各 TP4、EP4、注意力 DP4。这组分离部署的 24 对输出中只有 14 对逐字一致，未分片重跑也有波动，等价性尚未证实。

另一次独立引擎测试使用 SGLang e18209e712 和 Mooncake 39b3e9938a。四路分片相对单主机组的 12 个负载点中，P95 每输出词元耗时变化为 −0.09% 至 +1.39%。测量使用流式引擎接口，不含 HTTP 和分词。复用前还要核对表版本、分片归属和网络争用，不能据此认定不同模型可共用权重。

## 跨仓核查

显存、调度、计算和数据路径各读两页，160 行对应 144 个仓库，29 行推送时间在主窗外。四组第三页均未读，推送时间只作排查线索。[显存1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-16T22%3A20%3A00Z..2026-12-17T22%3A20%3A00Z&sort=updated) · [显存2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-16T22%3A20%3A00Z..2026-12-17T22%3A20%3A00Z&sort=updated) · [调度1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-16T22%3A20%3A00Z..2026-12-17T22%3A20%3A00Z&sort=updated) · [调度2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-16T22%3A20%3A00Z..2026-12-17T22%3A20%3A00Z&sort=updated) · [计算1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-16T22%3A20%3A00Z..2026-12-17T22%3A20%3A00Z&sort=updated) · [计算2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-16T22%3A20%3A00Z..2026-12-17T22%3A20%3A00Z&sort=updated) · [数据路径1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-16T22%3A20%3A00Z..2026-12-17T22%3A20%3A00Z&sort=updated) · [数据路径2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-16T22%3A20%3A00Z..2026-12-17T22%3A20%3A00Z&sort=updated)
