# 模型服务与 GPU 超配｜XPU 缓存兼容与 ROCm 预留

## HiCache 接上 Intel XPU 的行步长

SGLang #48600 于北京时间 12 月 8 日 17:44 合入。统一显存池的 host backing 按设备类型选分配器，stream 和 event 从目标设备模块取。GDN 和 MLA 的分层 MHA／MLA host pool 会把设备行步长传给 XPU AOT 搬运内核，依赖支持 row stride 的 XPU kernel #608；SWA 两个子池走整页 envelope，不传行步长。包装页的非连续 KV 沿用 indexed copy。[原 PR 与测试范围](https://github.com/sgl-project/sglang/pull/48600) · [调度与搬运补丁](https://api.github.com/repos/sgl-project/sglang/pulls/48600/files?per_page=100)

作者使用 Arc Pro B60 24 GB、torch 2.14.0+xpu，SWA、GDN、MLA 三类 tiny random 测试各通过 2/2。同为 packed 行时，新内核对公开 0.5.0 wheel 的旧内核中位比约 1.005×。新路径下另比 strided 与 packed，作者报告速度接近。范围是搬运内核和小型兼容验证，Inkling TriPool 未跑。跨模型共驻与租户隔离尚需验证。[内核与兼容性验证原件](https://github.com/sgl-project/sglang/pull/48600)

## ROCm 恢复 2 GiB 预留底线

vLLM #69471 于北京时间 12 月 8 日 23:37 合入。临时 3 GiB floor 恢复到 2 GiB，继续用 #67296 对 PyTorch reservation 增长的测量留出碎片余量，和已报道 #69994 的分配段切换互补。作者在 MI355X、nightly 20d8574 上只改 floor，五组 speculative decode 各跑十次，四组 10/10，MiMo 9/10。MiMo 一次失败由 torch 上限之外的 hipBLAS 分配触发。生产侧仍须分别预算库工作区、进程内分配、权重和活跃 KV。[原 PR 与五组回归](https://github.com/vllm-project/vllm/pull/69471) · [floor 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69471/files?per_page=100)

## 72 小时背景及跨仓覆盖

MixFusion 的文章 front matter 为 12 月 7 日 00:00 UTC，早于主窗。这里仅引用 Qwen-Image 扩散服务把不同分辨率请求放进同一批的思路。四类跨仓各读两页，160 行、147 个仓库，21 行 `pushed_at` 超窗。八页报告 incomplete_results=false，四个末页仍有 next，仓库目录只提供线索。[MixFusion 官文](https://vllm.ai/blog/2026-12-07-mixfusion) · [MixFusion 文章源日期](https://raw.githubusercontent.com/vllm-project/vllm-project.github.io/refs/heads/main/_posts/2026-12-07-mixfusion.md) · [显存第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-07T22%3A20%3A00Z..2026-12-08T22%3A20%3A00Z&sort=updated) · [调度第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-07T22%3A20%3A00Z..2026-12-08T22%3A20%3A00Z&sort=updated) · [算力第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-07T22%3A20%3A00Z..2026-12-08T22%3A20%3A00Z&sort=updated) · [数据路径第 2 页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-07T22%3A20%3A00Z..2026-12-08T22%3A20%3A00Z&sort=updated)
