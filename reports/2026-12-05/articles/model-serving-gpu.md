# 模型服务与 GPU 超配｜短请求突发进入 KV 预热预算

## 同一 token 预算，多请求槽会抬高临时峰值

vLLM #69927 于北京时间 05:28 合入。旧的可扩展 KV 缓存尺寸预热以少数长 prompt 消耗 token 预算，容易漏测 GDN 分块预填充按序列分配的临时状态。新增一步把相同预算分摊到更多请求槽，并在需要时为每个请求的 MTP 草稿位留空间。仅当这一步比原满预算步骤能容纳更多 prompt 时才运行。[原 PR 与作者试验](https://github.com/vllm-project/vllm/pull/69927) · [预热代码和测试改动](https://api.github.com/repos/vllm-project/vllm/pulls/69927/files?per_page=100)

## MI355X 上的突发对照

作者使用 MI355X、torch 2.13.0+rocm10.0.0、Qwen3.5-0.8B、MTP 3 和 2 GiB 的 KV margin floor，对照主线提交 5cfdcabb24。一次调用提交 1,024 条、每条 13 token，均可放进一个调度步。三轮一组，主线两组均未通过，PR 三组均通过。作者报告该模型的临时预留由 2.92 GiB 增至 4.50 GiB。默认 3 GiB floor 下另测到该模型的 KV 容量由 273.64 降至 272.2 GiB，吞吐对照接近。[原表、基线及适用边界](https://github.com/vllm-project/vllm/pull/69927)

![MI355X 上作者的短请求突发对照。Qwen3.5-0.8B、MTP 3、2 GiB floor，一次提交 1,024 条、每条 13 token。每组跑三轮，主线 0/2 组通过，PR 3/3 组通过。作者报告临时预留从 2.92 GiB 增至 4.50 GiB。](assets/kv-warmup-burst.png)

做容量规划时应分别计入驻留权重、持久 KV 与短请求高并发下的临时峰值。此处可扩展 KV 的回归证据覆盖单个 GDN 模型与指定 ROCm 环境。跨模型共驻后的资源隔离和线上 p99 尚需独立验证。[复现测试入口](https://api.github.com/repos/vllm-project/vllm/pulls/69927/files?per_page=100)

## 跨仓发现范围

显存方向读两页，调度、计算和数据路径各读一页。合计 100 行、96 个仓库，30 行的返回 pushed_at 在主窗外，四类仍有续页。这里的仓库更新时间用于发现线索，实际事件仍须核实正文和事件时点。[显存首屏](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-03T22%3A20%3A00Z..2026-12-04T22%3A20%3A00Z&sort=updated) · [显存第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-03T22%3A20%3A00Z..2026-12-04T22%3A20%3A00Z&sort=updated) · [调度](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-03T22%3A20%3A00Z..2026-12-04T22%3A20%3A00Z&sort=updated) · [计算](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-03T22%3A20%3A00Z..2026-12-04T22%3A20%3A00Z&sort=updated) · [数据路径](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-03T22%3A20%3A00Z..2026-12-04T22%3A20%3A00Z&sort=updated)
