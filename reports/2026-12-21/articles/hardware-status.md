# GB10 上两条低精度路径分别快在哪里？

## MXFP4 专家层

vLLM #71093 将 SM12x 上 gpt-oss 的 MXFP4 专家自动选择从 Marlin 改为 Humming。作者在 GB10、CUDA 13、锁频 2,000 MHz 下测 gpt-oss-20b，测试提交为 59dceff63b。每组重新启动服务，关闭前缀缓存，按 Marlin、Humming、Humming、Marlin 排列。各次结果取五次中位数。[PR #71093](https://github.com/vllm-project/vllm/pull/71093) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71093/files?per_page=100)

|负载|Marlin 两轮|Humming 两轮|
|---|---:|---:|
|512 入、1 出，毫秒|104.6 / 108.0|96.1 / 96.5|
|2,048 入、1 出，毫秒|289.2 / 289.4|253.9 / 254.9|
|批量 1 解码，tok/s|45.7 / 45.4|46.4 / 46.3|
|批量 8 解码，tok/s|212.7 / 213.4|219.6 / 221.7|

前两行是单请求预填充对照，耗时约降 8% 和 12%。后两行用 128 词元提示生成 256 个词元，吞吐分别约增 1.5% 和 3% 至 4%。长提示的改善不能直接套到逐词生成。

## NVFP4 线性层

#70823 针对 SM121 的 W4A16 线性层，自动选择优先 Humming，条件不满足时回退 Marlin。这里不含 SM120。作者在 GB10 用 Muse-Glimmer-30B-NVFP4、提交 db0c0c7b27 对照 Marlin，关闭前缀缓存，每组新启服务，五次取中位数。单请求输出一个词元时，512 和 2,048 词元输入的耗时分别约降 39% 和 38%。128 入、256 出的解码吞吐约增 1% 至 3%。[PR #70823](https://github.com/vllm-project/vllm/pull/70823) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/70823/files?per_page=100)

两组改动的模型、量化格式和层类型都不同，不能叠加增幅。[RTX 4090 上的视觉预算](/ai-infra-reports/2026-12-21/small-model-status/)还受启动时的模拟输入影响。跨仓数据通路只检查了[第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-19T22%3A20%3A00Z..2026-12-20T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-19T22%3A20%3A00Z..2026-12-20T22%3A20%3A00Z&sort=updated)，未据仓库活跃度推断硬件实测。
