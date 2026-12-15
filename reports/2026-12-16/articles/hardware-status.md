# 硬件与算子｜MI355X 草稿专家耗时减少，整步为何没有加速？

12 月 15 日（UTC）合入的 vLLM #74531 让 ROCm 上 DeepSeek-V4.1 的 DSpark 草稿专家参与负载均衡。目标模型启用专家均衡时，草稿侧默认跟随，可用 `draft_enable_eplb=false` 恢复原行为。[PR #74531](https://github.com/vllm-project/vllm/pull/74531) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74531/files?per_page=100)

## 每步省下 42.8 微秒，能否覆盖额外成本

作者用 8 张 MI355X、ROCm 10.1、DeepSeek-V4.1-Flash、DEP8 做 AgentX 并发 512 剖析。合成接受长度为 3.51，目标专家同步均衡 R=8，草稿端对比关闭与开启 R=8。采样窗口内，ROCm 的门控跳过了所有重排，没有专家实际迁移。每步草稿 MoE 的拟合耗时从 394.4 降到 351.6 微秒，降幅 10.9%。节省量约占整步的 0.25%，整步拟合耗时增加约 0.4%，作者将其归为未改动的目标模型部分带来的噪声。应同时记录专家副本的显存、迁移通信和每步耗时。

另一次 3,600 秒实验叠加 #74254 和 #74259，各组仅跑一次，两个参照来自另一同型节点。另有四项单元测试失败，原因是仅支持 CUDA 的 FlashInfer NVFP4 后端无法在 ROCm 上运行。这四项属于独立测试记录。现有结果不足以证明端到端提速。

## GB10 的约束来自单个分块

同日合入的 #74492 修复 DGX Spark 的 GB10（SM121）上 QSA 索引器预填充启动失败。部分形状要求 155,648 字节共享内存，设备上限为 101,376 字节。补丁在超限时缩小分块，能放下则保留原表。增加整卡空闲显存不会改变这个上限，验收时需逐个核对索引形状和设备资源。[PR #74492](https://github.com/vllm-project/vllm/pull/74492) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74492/files?per_page=100)

[数据路径第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-14T22%3A20%3A00Z..2026-12-15T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-14T22%3A20%3A00Z..2026-12-15T22%3A20%3A00Z&sort=updated)只提供候选线索，后续页未查。
