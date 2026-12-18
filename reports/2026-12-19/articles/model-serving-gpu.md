# GPU 服务｜vLLM 补写请求末尾的检查点，SGLang 给视觉塔留出显存

## 最后一个块为什么没有写回

vLLM 的 SimpleCPUOffload 在主动写回模式下，可能先结束连接器的写入跟踪，随后才公布请求结束时的检查点键。常规扫描也可能已经越过相关块。即使恢复逻辑找对了边界，CPU 上仍缺少对应的数据。[PR #70835](https://github.com/vllm-project/vllm/pull/70835) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/70835/files?per_page=100)

新顺序是在结束跟踪前公布保留键，再检查仍被持有的 GPU 块。若主键已存在，但指向更长前缀的别名缺失，就要复制新数据。把别名直接挂在旧快照上，会让恢复端读到较短的历史。

![作者在单张 B200 上运行 Qwen3.5-0.8B-text-only，块长 576，重置 GPU 缓存后，同步和异步调度的 CPU 命中均从 576 增至 1,152 个词元。](assets/checkpoint.png)

作者用 4cb4da8944 源码和 nightly 94e09ea83 的原生扩展运行真实训练的 GDN 模型，GPU KV 预算 512 MiB，CPU KV 预算 64 MiB，保留参数为 0。两种调度下都用冷启动结果核对生成的 8 个词元和前五项对数概率。命中多出一块并不能说明首词等待缩短。额外的写回可能挤掉其他请求的前缀，也无法找回已释放的滑窗块。惰性路径没有改变。

## 视觉塔需要多少余量

DeepSeek-V4.1 把视觉层数等字段放在配置顶层。SGLang 的自动预算此前只查找嵌套视觉配置，漏掉了这部分开销。修正后，在图捕获后的预算路径上，每卡为视觉塔预留 8 GiB，相应减少 KV 配额。显式设置静态比例、纯语言模式和分离部署的解码工作进程不受这项自动调整影响。[PR #58561](https://github.com/sgl-project/sglang/pull/58561) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/58561/files?per_page=100) · [Flash-1214 模型卡](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/1589ebaad349c28fa53ee02584ff0b48c1728522/README.md)

作者用四张 B300 运行 DeepSeek-V4.1-Flash-1214 高吞吐配置。在 360 秒的电脑操作负载中，手动设置 0.875 近似模拟补丁算出的 0.87522，与原自动值 0.905 对照。每 0.5 秒采样一次 NVML，用总量减去峰值占用。各轮最低空闲显存从 0.76–2.52 GiB 提高到 6.50–10.31 GiB。各负载的请求速率比为 0.997–1.032，来自两组配对均值。

测试包括 128 会话、32 会话逐轮重编码和 32 会话关闭前缀缓存三种负载。测试期间 KV 使用峰值只有约 7%。在 128 会话一档，KV 池从 6,980 万缩至 6,460 万个词元。评估多实例部署时应同时重放长前缀和截图密集请求，记录抢占、分配失败及尾延迟，不能用空闲显存直接换算可增开的实例数。

## 跨仓检索范围

显存、调度、计算和数据路径各读两页，共 160 行、141 个仓库，31 行推送时间在主窗之外。四组均有第三页未读，排名和推送时间只作线索。[显存1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-17T22%3A20%3A00Z..2026-12-18T22%3A20%3A00Z&sort=updated) · [显存2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-17T22%3A20%3A00Z..2026-12-18T22%3A20%3A00Z&sort=updated) · [调度1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-17T22%3A20%3A00Z..2026-12-18T22%3A20%3A00Z&sort=updated) · [调度2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-17T22%3A20%3A00Z..2026-12-18T22%3A20%3A00Z&sort=updated) · [计算1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-17T22%3A20%3A00Z..2026-12-18T22%3A20%3A00Z&sort=updated) · [计算2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-17T22%3A20%3A00Z..2026-12-18T22%3A20%3A00Z&sort=updated) · [数据路径1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-17T22%3A20%3A00Z..2026-12-18T22%3A20%3A00Z&sort=updated) · [数据路径2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-17T22%3A20%3A00Z..2026-12-18T22%3A20%3A00Z&sort=updated)
