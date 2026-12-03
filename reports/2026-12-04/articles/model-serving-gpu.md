# 模型服务与 GPU 超配：SDSA 工作区与连续 KV 页写回

## Nemotron Shortcut 分开解决启动容量和 decode KV 副本

vLLM #71276 于北京时间 12 月 4 日 03:20 合入。启用 MTP 时，原索引缓冲区的规模随请求数、推测步长度及最大上下文共同增长。补丁按面板收集 SDSA 阈值样本，把密集 decode 打分切到 2 GiB 预算内。跨分块时，并列第 K 名的选择顺序可能变化。[原 PR 与对照](https://github.com/vllm-project/vllm/pull/71276) · [索引及 DCP 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71276/files?per_page=100)

可选的 BF16 DCP 按位置分片 KV 和索引键，各 rank 的候选合并为全局 Top-K，局部输出再归并。预填充先聚合上下文，继续走 TP 路径。开 DCP 时，FP8 或 NVFP4 KV 配置会在启动时被拒绝。[分片、归并与支持条件](https://api.github.com/repos/vllm-project/vllm/pulls/71276/files?per_page=100)

作者在单节点 TP+MTP、FlashInfer 0.7.6 下报告，限工作区后此前启动失败的长上下文可以启动。另一项对照中，DCP 容量约为单独 TP 的 3.7 倍。在多轮测试要求用户输出速率中位数高于 50 tok/s、TTFT p90 低于 2 秒时，TP 单独为 14 会话，DCP 为 28。接近最大长度的冷 prompt 在 DCP 下预填充约慢 8%。会话实验的具体 GPU SKU 和卡数未见明确记录。[作者实验口径与代价](https://github.com/vllm-project/vllm/pull/71276)

## HiCache 合并写向连续主机页的拷贝

SGLang #52465 于北京时间 12 月 3 日 16:30 合入。MHA 的 `page_first`、`kernel` I/O 路径按连续 host slot 合并 D2H 写回，并在适用情形扩大每轮可暂存量，保留字节和顺序。页大小为 1 时，原版每轮 64 token，修订版在 64 MiB 的 K/V 暂存区约束下最多 4,096 token，并维持至少 64 页的计算下限。固定主机池的暂存还受池容量约束，跨步存放的设备行跳过这项暂存调整。地址不连续时没有可合并的拷贝。[原 PR 与两组实验](https://github.com/sgl-project/sglang/pull/52465) · [连续写回补丁](https://api.github.com/repos/sgl-project/sglang/pulls/52465/files?per_page=100)

![作者单测 H200 写回，32K token、BF16、32 层、8 个 KV head、head dim 128，主机槽连续。页大小 1 时 267→92 ms，页大小 16 时 105→92 ms。](assets/hicache-writeback.png)

上图是单独写回测试。另一个 Qwen3-14B、TP1、页大小 1 的多轮对照使用 64 客户端、4K-token 每轮、共 6 轮，两组各跑两次。作者录得 TTFT p90 从 7.17 秒降至 6.46 秒，请求吞吐从 2.41 增至 2.60 req/s。服务结果与单写回时间各自成立。[单写回、页大小与多轮服务原表](https://github.com/sgl-project/sglang/pull/52465)

多实例容量仍要分别核算独立权重、运行 KV、算子与图工作区、传输回载和抢占余量。这两项作者证据没有测同卡异模型合驻、租户隔离或生产 SLO。

## 跨仓发现范围

显存、调度、计算和数据路径各读两页，共 160 行、145 个仓库，29 行返回的推送时间在主窗外。四类第二页均有续页，目录记录只用于发现线索。[显存](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-02T22%3A20%3A00Z..2026-12-03T22%3A20%3A00Z&sort=updated) · [调度](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-02T22%3A20%3A00Z..2026-12-03T22%3A20%3A00Z&sort=updated) · [计算](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-02T22%3A20%3A00Z..2026-12-03T22%3A20%3A00Z&sort=updated) · [数据路径](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-02T22%3A20%3A00Z..2026-12-03T22%3A20%3A00Z&sort=updated)
