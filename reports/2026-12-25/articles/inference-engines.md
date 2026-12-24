# 推理引擎每日变动：SGLang 把 FP4-MX 解量化并入 Triton 解码

本次核查覆盖北京时间 12 月 24 日 06:20 至 25 日 06:20。vLLM 和 SGLang 的提交、关闭 PR 列表均查到窗口下界，两家全状态 PR 各看首批 30 条，开放项覆盖不完整。

## vLLM

12 月 24 日 UTC 合入的 [#77508](https://api.github.com/repos/vllm-project/vllm/pulls/77508) 先用 CPU 总槽数排除整批放不下的前缀。容量与空闲量的差异、H200 回放条件见[模型服务篇](/ai-infra-reports/2026-12-25/model-serving-gpu/)。[发布列表](https://api.github.com/repos/vllm-project/vllm/releases?per_page=5) 最近为 v0.35.0，本次只确认代码合入。[官方归档](https://vllm.ai/blog/archive) 首篇是标注 12 月 23 日的 GLM-5.4 文章，原文未给精确时刻，已与昨日进展去重。

## SGLang

假设一个很大的 KV 池只有一条请求在解码。旧路径先把整池解量化，计算量随池容量增长。12 月 24 日 UTC 合入的 [#60612](https://api.github.com/repos/sgl-project/sglang/pulls/60612)（`6512f42`）让 Triton 分段解码直接读取压缩值和缩放因子，续写则按 `kv_indices` 取活跃行再解量化。适用范围为非 MLA、平坦布局的 `fp4_mx_block16`，不含 E4M3 压缩路径或 DCP 解码。

作者在 H200 NVL 141 GB 上比较 `31290385` 与 `a82e309e`，用 CUDA 13.2、PyTorch 2.15.0+cu132、Triton 3.9.0，`max_kv_splits=8`。固定池容量 1,845,345 槽，40 个查询头、8 个 KV 头、头维 128，序列长 4096，无共享前缀。

20 次算子测量的中位数，批量 1 从 21.60 降到 0.078 毫秒，批量 256 从 22.64 降到 2.430 毫秒。基线包含旧的整池解量化。批量 1 时，单独 BF16 注意力仅 0.066 毫秒。下一步应固定活跃长度再调池容量，另测端到端时延，不能把算子耗时比当在线吞吐增幅。

[发布列表](https://api.github.com/repos/sgl-project/sglang/releases?per_page=5) 最近为 v1.0.1，未据此认定包含该合入。[SGLang 博客](https://www.sglang.io/blog) 的 Hy4.1-flash 和 GLM-5.4 两篇以及 [LMSYS 的 H200 分离部署文章](https://www.lmsys.org/blog/2026-12-23-deepseek-v41-flash-h200-1p1d/) 都只核到 12 月 23 日，缺少精确时刻，未单列为本窗事件。

## DeepInfer

[提交列表](https://api.github.com/repos/deepseek-ai/DeepInfer/commits?per_page=100) 最新为 12 月 16 日，[发布列表](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=5) 为空。[全状态 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?state=all&sort=updated&direction=desc&per_page=30) 首批 30 条查到窗口下界，HiSparse 主机卸载提案 #172 仍开放，窗口内未见可核实的新合入。[基础设施索引](https://github.com/deepseek-ai/open-infra-index) 与 [README](https://github.com/deepseek-ai/DeepInfer) 也未见本窗技术文章，后者 News 最新标 11 月 28 日。

开源版只列 DeepSeek-V4.1-Flash 离线推理，覆盖 NVIDIA SM100 和搭配 aarch64 主机的 Ascend 950。要评估在线服务，还需补齐完整 KV 系统、分离和负载均衡，再做负载测试。

[按行读取补丁](https://api.github.com/repos/sgl-project/sglang/pulls/60612/files?per_page=100)
