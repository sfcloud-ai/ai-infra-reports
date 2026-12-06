# 模型服务与 GPU 超配｜Mooncake 借用引擎余下的 HBM

## 划出独立的 Mooncake HBM 段

SGLang #53975 于北京时间 12 月 6 日 22:46 合入。引擎先建本地 KV 池和 CUDA graph，自动模式在保留余量后把可用 HBM 划段并挂到 Mooncake。支持时用 CUDA fabric handle 让 NVLink 域内的引擎直接读，其他环境根据拓扑用单节点 CUDA IPC 或 GPUDirect RDMA。卸载时先从 Mooncake 解注册，再释放底层存储。实现依赖 Mooncake #5953。[原 PR、分段与清理顺序](https://github.com/sgl-project/sglang/pull/53975) · [注册与释放补丁](https://api.github.com/repos/sgl-project/sglang/pulls/53975/files?per_page=100)

## 借出多少取决于工作集与在途 KV

GB300 对照用 DeepSeek-V4-Flash、每 GPU 一个 TP1 引擎、fabric NVLink。两引擎共用 Mooncake master，合成 token 的闭环负载共 96 会话、每会话六轮、同时跑八个会话，首轮约 128K token。仅设备 KV 的基线与「2M-token 本地 KV 池加每卡借 59 GB」对照中，逐轮随机路由吞吐为 0.95→2.02 req/s，同一路由的 TTFT p90 为 9.4→0.71 秒。固定到同一引擎的会话路由为 2.38→2.30 req/s。[GB300 两种路由与作者对照](https://github.com/sgl-project/sglang/pull/53975)

另一组 GB300 PD 使用 MiniMax-M3.1-Flash 的 20 分钟多轮轨迹，两个 DEP4 prefill worker 各有每 rank 200 GB 的 Host 段，一个 DEP16 decode worker 所在每节点有 800 GB 的 Host store，共享池已容纳工作集。并发 340 时，decode KV 池从默认的 4.9M 缩至 1.5M token，每卡借出 120 GB，吞吐从 83.8K 降到 75.6K token/s/GPU，TTFT p90 从 1.46 升到 6.04 秒。部署需分别预算独立权重、本地活跃 KV、图和读取暂存，按峰值在途请求校准可借额度。缓存复用还要求模型和缓存键相容，原试验没有跨模型权重共用或租户隔离的数据。[独立 PD 配置、工作集与负向对照](https://github.com/sgl-project/sglang/pull/53975)

配套的 [#53973 整对象读取暂存](/ai-infra-reports/2026-12-07/inference-engines/) 改的是读回路径，有独立的缓冲和对照。[配套暂存补丁](https://api.github.com/repos/sgl-project/sglang/pulls/53973/files?per_page=100)

## 跨仓发现范围

四类各实读两页，共 160 行、143 仓，18 行返回的 `pushed_at` 在主窗外。显存、调度、算力第二页仍有 next。数据通路首页报告总数 42 且当时有第 3 页链接，第二页快照总数为 40，未给 next。目录行用于找线索，事件正文另核。[显存第 1 页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-05T22%3A20%3A00Z..2026-12-06T22%3A20%3A00Z&sort=updated) · [显存第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-05T22%3A20%3A00Z..2026-12-06T22%3A20%3A00Z&sort=updated) · [调度第 1 页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-05T22%3A20%3A00Z..2026-12-06T22%3A20%3A00Z&sort=updated) · [调度第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-05T22%3A20%3A00Z..2026-12-06T22%3A20%3A00Z&sort=updated) · [算力第 1 页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-05T22%3A20%3A00Z..2026-12-06T22%3A20%3A00Z&sort=updated) · [算力第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-05T22%3A20%3A00Z..2026-12-06T22%3A20%3A00Z&sort=updated) · [数据通路第 1 页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-05T22%3A20%3A00Z..2026-12-06T22%3A20%3A00Z&sort=updated) · [数据通路第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-05T22%3A20%3A00Z..2026-12-06T22%3A20%3A00Z&sort=updated)
