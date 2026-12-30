# 推理引擎每日变动：补齐压缩索引、缩小打分范围和合并专家传输

本期按北京时间 12 月 30 日 06:20 至 31 日 06:20 检查。开放和关闭的 PR 分开按更新时间倒序翻到窗口下界或末页，动态排序仍可能造成重复或遗漏。下文时间采用 UTC，合入按合并时间，在审按创建时间。

## vLLM

GLM-5.3-Flash 每四个连续的键形成一条稀疏索引。预填充从位置 7 开始，仍要用到位置 4 至 6 的键和门分数。旧逻辑可能跳过写入，也可能误读同一批里上一条请求的数据。

12 月 30 日 13:33 合入的 [#63471](https://api.github.com/repos/vllm-project/vllm/pulls/63471)（7aea2321）[检查槽位连续性](https://api.github.com/repos/vllm-project/vllm/pulls/63471/files?per_page=100)。以尾槽 t 为准，回退 d 行，只有槽号等于 t−d 时才取批内数据，否则从本请求缓存补齐。解码、调度和缓存布局未变。早期独立收集实现的测试不能直接用于合并版。建议在 CUDA、ROCm 上复测双请求、非对齐切分、带填充的尾块和前缀命中，逐项比对写入内容。

[开放 PR](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=open) 读了 [11 页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=11&per_page=100&sort=updated&state=open)，第 7 页局部乱序后继续核查。[关闭 PR](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) 和[提交](https://api.github.com/repos/vllm-project/vllm/commits?per_page=100) 各 2 页。本期合并晚于 [12 月 25 日的 v0.36.0](https://api.github.com/repos/vllm-project/vllm/releases?per_page=5)。[博客](https://vllm.ai/blog/archive) 已读 [Cloud TPU 后端](https://vllm.ai/blog/2026-12-30-vllm-omni-torchtpu)（12 月 30 日）、[MAGI-2](https://vllm.ai/blog/2026-12-29-magi2-day0)、[MiniCPM-o 5.5](https://vllm.ai/blog/2026-12-29-minicpm-o-5-5) 和 [vime](https://vllm.ai/blog/2026-12-29-vime-v0-4-0)（后三篇为 29 日）。只有日期，不能确认落在本期窗口。

## SGLang

DeepSeek-V4.1-Flash 第 20 层每行选出最多 2048 个候选块，每块 8 个位置。原来传给第 24、28、32、36 层的掩码省了读键，打分和选优仍扫整行。12 月 30 日 14:37 合入的 [#63150](https://api.github.com/repos/sgl-project/sglang/pulls/63150)（576445ce）[直接传候选槽位](https://api.github.com/repos/sgl-project/sglang/pulls/63150/files?per_page=100)，限 Hopper 不做推测验证的解码路径。带验证的路径仍用掩码。

单张 H200、64 行、每行可见 65,536 个位置、长度上限 131,072，使用 SGLang 自身的 top-k。五层从打分到写回，耗时从 1644.5 降至 610.9 微秒。CUDA 图重放 100 次，每轮清空 L2 后计时，结果取中位数。这只覆盖局部操作，不能据此预测 H100 或在线时延。

缩小打分范围也可能多占显存。另测 640 行、长度上限 16,640 时，保留内存由 15.2 增至 45.0 MiB。不同上限下，增量最高可达每行 48 KiB。应逐档核对峰值和同分时的选位顺序，再测真实负载的尾延迟。

[开放 PR](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=open) 读到[第 12 页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=12&per_page=100&sort=updated&state=open)，[关闭 PR](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) 共 3 页，[提交](https://api.github.com/repos/sgl-project/sglang/commits?per_page=100) 共 2 页。合并晚于 [12 月 22 日的 v1.0.1](https://api.github.com/repos/sgl-project/sglang/releases?per_page=5)。[官方博客](https://www.sglang.io/blog) 首批可见 12 月 23 日的 Hy4.1-flash 和 GLM-5.4，未见窗内文章。另查 [LMSYS 索引](https://www.lmsys.org/blog/) 并读了 [MAGI-2](https://www.lmsys.org/blog/2026-12-29-magi-2-day0-support/)，标注 12 月 29 日，时刻和时区待核。

## DeepInfer

多个专家分到同一张目标卡时，能否共用一次激活传输？12 月 30 日 05:52 提交的 [#449](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls/449) 仍在审，分支头为 46cc1945。[SM120 MegaMoE EP 方案](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls/449/files?per_page=100) 在一个常驻内核中完成派发、专家计算和归并。路由专家使用 MXFP4 权重和 MXFP8 激活，从 384 个专家选 6 个，另有 1 个 FP8 共享专家。

单机 RTX PRO 6000 Blackwell Server Edition，PCIe Gen5 x16，CUDA 13.0、NCCL 2.30.7。预填充单层 CUDA 图相对 Cake 的时延降幅，EP4 单 NUMA 为 42.00%，EP8 双 NUMA 为 37.23%。对每个批量先按随机种子取时延中位数，再求 12 档批量的降幅中位数。路由均匀随机，未计编译和捕图。应按真实专家负载偏斜和跨 NUMA 比例复测，并另计路由、工作区和权重转换成本。

[主线文档](https://github.com/deepseek-ai/DeepInfer) 只列 DeepSeek-V4.1-Flash 离线推理，硬件为 SM100 或 aarch64 主机配 Ascend 950。在线部署仍需 KV 管理、预填充与解码分离及负载均衡。不能据这项提案判断主线已经支持 SM120。

[开放 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=open) 100 条、[关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) 53 条和[提交](https://api.github.com/repos/deepseek-ai/DeepInfer/commits?per_page=100) 12 条，各读一页。最新提交为 12 月 16 日，[发布列表](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=5) 为空。[DeepSeek 动态](https://www.deepseek.com/news/) 最新可见 9 月 10 日，结合[基础设施索引](https://github.com/deepseek-ai/open-infra-index) 和项目说明，未见窗口内的技术文章。
