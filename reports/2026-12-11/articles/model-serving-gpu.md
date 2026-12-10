# 模型服务与 GPU 超配｜混合模型跨流水线怎样交接 KV 与循环状态

一个混合模型把预填充分到两段流水线时，解码端要从不同 GPU 取回注意力 KV、卷积状态和 SSM 循环状态。12 月 10 日（UTC）合入的 vLLM #71685 让 NIXL pull 能处理这类分区。每一段仍须有注意力层，纯 SSM 段缺少相应的块切分信息，启动时会被拒绝。[PR #71685](https://github.com/vllm-project/vllm/pull/71685) · [代码与补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71685/files?per_page=100)

## 解码端怎样找到每一层

预填充端各段只登记本段持有的状态区域。解码端逐段握手，按层匹配描述符，再从对应的张量并行（TP）rank 读取请求页。兼容性摘要中的后端集合只计注意力后端。这个改动解决同一模型跨实例的状态交接。不同模型仍需独立预算权重，租户间的 KV 隔离也要单独验证。

## 读取成功后还要比对输出

作者在单个 B300 节点上运行 Qwen3.5-9B，解码侧固定 PP1。36 条提示各长 127 至 8,192 token，逐条送入预填充和解码，使用 eager、贪心生成 32 token。下图两组都关闭前缀缓存，比较的是预填充从 PP1 改为 PP2 后，输出与各自 PP1 基线逐 token 相同的请求数。

![Qwen3.5-9B 单 B300 节点，关闭前缀缓存，36 个提示逐条执行。预填充 PP2 对各自 PP1 基线，TP1 到 TP1 的 72 次读取均成功、35 条输出逐 token 相同，TP2 到 TP2 的 144 次读取均成功、13 条相同。](assets/nixl-pull.png)

单独运行预填充引擎、去掉 NIXL 后，作者也观察到相近的差异。排查时应保留这组对照，再查每段的页映射。Qwen3-Next 和 Mamba2 的证据限于布局测试。多租户并发下的峰值状态占用、端到端吞吐和尾延迟仍待测量。[实验表与独立预填充对照](https://github.com/vllm-project/vllm/pull/71685)

## 跨仓检索范围

显存、调度、计算和数据路径各读两页，合计 160 行、144 个仓库，19 行推送时间落在主窗外。四类末页都有下一页，检索结果只用于找线索。[显存首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-09T22%3A20%3A00Z..2026-12-10T22%3A20%3A00Z&sort=updated) · [显存第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-09T22%3A20%3A00Z..2026-12-10T22%3A20%3A00Z&sort=updated) · [调度首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-09T22%3A20%3A00Z..2026-12-10T22%3A20%3A00Z&sort=updated) · [调度第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-09T22%3A20%3A00Z..2026-12-10T22%3A20%3A00Z&sort=updated) · [计算首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-09T22%3A20%3A00Z..2026-12-10T22%3A20%3A00Z&sort=updated) · [计算第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-09T22%3A20%3A00Z..2026-12-10T22%3A20%3A00Z&sort=updated) · [数据路径首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-09T22%3A20%3A00Z..2026-12-10T22%3A20%3A00Z&sort=updated) · [数据路径第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-09T22%3A20%3A00Z..2026-12-10T22%3A20%3A00Z&sort=updated)
