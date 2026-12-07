# 模型服务与 GPU 超配｜训练与 rollout 交替怎么归还显存

## 训练与 rollout 交替回收

vLLM 官方文章于北京时间 12 月 7 日 17:00 发布。流程协调 level-1 sleep、KV 释放和权重的主存备份，随后管理 worker、CUDA graph 和通信资源的回收与恢复。作者区分已进 main 的改动，包括移除 API 侧 CUDA context、`cudaHostAlloc` 备份、图池释放、`--enable-nccl-comm-suspend` 与单节点 TP checkpoint，以及完整实验依赖的分支、额外 NCCL 和未合补丁。[官方文章与主线清单](https://vllm.ai/blog/2026-12-07-sleep-whole-gpu) · [留存文章源 Markdown](https://raw.githubusercontent.com/vllm-project/vllm-project.github.io/refs/heads/main/_posts/2026-12-07-sleep-whole-gpu.md)

DeepSeek-V4.1-Flash、GB300、DP4EP4、驱动 610 的作者实验里，最忙卡睡眠后的显存残留从 16,730 MiB 降到 3 MiB。分步和 pinned-staging 多轮表里，部分 GPU 仍有 125–129 MiB 残留。作者的重载 UVM 模块处理在宿主内存高压试验中将 132 个 GPU 样本都降至 3 MiB，这一步由宿主完成。首轮过后，睡眠 3–6 秒，唤醒 4–7 秒。文中同四卡 FSDP2 训练另用 46B、序列长 8192，其主要收益来自 microbatch 由 1 提到 2。部署时分开核算独立权重、活跃 KV、图池、主存备份和通信重建时间。DP+EP 完整实验依赖特定分支和额外 NCCL 补丁，数字只适用于该实验，在线多租户并发与尾延迟仍缺数据。[实验条件、各阶段增量和训练对照](https://raw.githubusercontent.com/vllm-project/vllm-project.github.io/refs/heads/main/_posts/2026-12-07-sleep-whole-gpu.md)

## ROCm 分配器的独立修复

北京时间 12 月 7 日 23:31 合入的 #69994，在可扩展 KV 设置 torch allocator cap 时临时启用 expandable segments，撤下 cap 时恢复原设置。用户显式配置优先。它针对 cap 内空闲页碎片引起的分配失败。[原 PR 与作者测试](https://github.com/vllm-project/vllm/pull/69994) · [allocator 切换和恢复补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69994/files?per_page=100)

作者用单 MI355X 288 GiB、torch 2.13.0+rocm10.0.0，跑 Gemma 4 E4B MTP 的 GSM8K。默认 margin 下，启动 OOM 从 5/20 次到 0/38 次，评估期每次峰值 torch reservation 的中位数从 24.68 到 23.10 GiB。KV 缓存大小不变，CUDA、TP>1、KV connectors 和权重更新未验证。[ROCm 验证表及边界](https://github.com/vllm-project/vllm/pull/69994)

四类跨仓各查两页，共 160 行、145 个不同仓库，20 行 `pushed_at` 超出主窗。八页 provider incomplete 均为 false，四类末页仍有 next，目录行只作发现线索。[显存首屏](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-06T22%3A20%3A00Z..2026-12-07T22%3A20%3A00Z&sort=updated) · [显存第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-06T22%3A20%3A00Z..2026-12-07T22%3A20%3A00Z&sort=updated) · [调度第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-06T22%3A20%3A00Z..2026-12-07T22%3A20%3A00Z&sort=updated) · [算力第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-06T22%3A20%3A00Z..2026-12-07T22%3A20%3A00Z&sort=updated) · [数据路径第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-06T22%3A20%3A00Z..2026-12-07T22%3A20%3A00Z&sort=updated)
