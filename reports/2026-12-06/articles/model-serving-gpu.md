# 模型服务与 GPU 超配｜KV 页归还时如何恢复进程级上限

## 上限跟随 KV 物理页生命周期

北京时间 12 月 5 日 16:32 合入的 vLLM #71851，把 PyTorch 进程级 caching allocator cap 的处理移到可扩展 KV 缓存内部。释放物理页时保存并撤下上限，重提交时恢复旧值。如果中途已显式设置新上限，就沿用新值。重复释放保留原保存值，彻底 free 会清理状态。sleep、显式释放 KV、权重重载借用通过同一生命周期处理。[原 PR 与验证](https://github.com/vllm-project/vllm/pull/71851) · [实现与测试补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71851/files?per_page=100)

## H200 上验证的是同进程借用

作者用单进程 V1、Qwen3-0.6B、`gpu_memory_utilization=0.35` 在 H200 运行 sleep level 1。睡眠前 cap 为 94.07 GiB，撤下 cap 后同进程成功分配 95.07 GiB，唤醒后 cap 恢复，前后同一个 greedy 样本输出一致。作者在指定 nightly 跑过四项相关测试。94.07 GiB 是上限，95.07 GiB 是一次实际分配量，两者对应不同口径。[H200 nightly 与端到端记录](https://github.com/vllm-project/vllm/pull/71851)

容量规划仍需分别计入权重、活跃 KV、临时工作区和唤醒所需的回收空间。该验证覆盖单进程借用和恢复，跨租户隔离、并行共驻和恢复尾延迟仍需实测。[单进程路径与回归范围](https://api.github.com/repos/vllm-project/vllm/pulls/71851/files?per_page=100)

## 跨仓发现范围

显存、调度、计算和数据路径各读首屏 20 条，合计 80 行、71 个仓库。24 行的 `pushed_at` 在主窗外。四份响应均有续页，仓库时间仅用于找线索，入选依据另核事件正文和时点。[显存](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-04T22%3A20%3A00Z..2026-12-05T22%3A20%3A00Z&sort=updated) · [调度](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-04T22%3A20%3A00Z..2026-12-05T22%3A20%3A00Z&sort=updated) · [计算](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-04T22%3A20%3A00Z..2026-12-05T22%3A20%3A00Z&sort=updated) · [数据路径](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-04T22%3A20%3A00Z..2026-12-05T22%3A20%3A00Z&sort=updated)
