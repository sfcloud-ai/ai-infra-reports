# 推理引擎每日变动｜Mooncake 扩到预填充流水线

## vLLM

本期主窗已核验的 [短请求预热 #69927](/ai-infra-reports/2026-12-05/model-serving-gpu/)、[Qwen4 MoE #71659](/ai-infra-reports/2026-12-05/model-architecture-status/)、[Gemma 草稿绑定 #71205](/ai-infra-reports/2026-12-05/small-model-status/) 分别在所属专题登记。closed PR 第五页达到主窗下界，默认分支 commits 和 releases 另做有限查询，分支、版本和更宽回看仍有缺口。[closed PR 第五页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=5&per_page=40&sort=updated&state=closed) · [默认分支提交](https://api.github.com/repos/vllm-project/vllm/commits?per_page=100&since=2026-12-03T22%3A20%3A00Z&until=2026-12-04T22%3A20%3A00Z) · [发布列表](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [vLLM 官方文章索引](https://vllm.ai/blog/archive)

## SGLang

#53143 北京时间 00:11 合入。在 PD prefill 的 `layer_wise` 模式，PP0 合并本轮各 stage 的 Mooncake key 探测并广播可恢复前缀边界。后续 stage 在该边界内匹配。若设备已有前缀在准入前被淘汰到探测起点以下，则重算该尾段。加载失败在流水线内传播以终止相关请求。各 rank 的 offload ACK 经 PP0 汇总，统一释放节点。适用范围是 Mooncake 后端、无 DP attention 的 PD prefill。prefetch 与运行时挂卸载仍要求 PP1。[原 PR、机制及测试](https://github.com/sgl-project/sglang/pull/53143) · [探测、边界和共识代码](https://api.github.com/repos/sgl-project/sglang/pulls/53143/files?per_page=100)

作者在 B300 用 61 层 DSA 假权重、prefill PP2×TP2、decode TP4 和 Mooncake RDMA，做多轮前缀闭环压测（`max_new_tokens=1`）。约 15K token、48 并发在途的短档，上一版 PR 为 6.94–6.98 req/s，本版 10.45–10.46。约 105K token、32 并发在途的长档由 1.37–1.40 到 2.25–2.27 req/s。每组跑两次，两版外部命中率约 96%。作者另报告注入失败时，各 stage 均终止受影响请求。上述数字覆盖该模拟权重和前缀分布，生产端到端延迟仍须实测。[原表与注入失败结果](https://github.com/sgl-project/sglang/pull/53143)

closed PR 第六页达到主窗下界，默认分支 commits 与 releases 各读两页。#55182 仍开放。v1.0.0 于北京时间 06:25:32 发布，比截稿晚 5 分 32 秒。SGLang、LMSYS 技术文章本期主要到索引层。[closed PR 第六页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=6&per_page=40&sort=updated&state=closed) · [默认分支提交第二页](https://api.github.com/repositories/740303686/commits?page=2&per_page=100&since=2026-12-03T22%3A20%3A00Z&until=2026-12-04T22%3A20%3A00Z) · [发布记录第一页](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [发布记录第二页](https://api.github.com/repositories/740303686/releases?page=2&per_page=20) · [开放 PR](https://github.com/sgl-project/sglang/pull/55182) · [SGLang 博客索引](https://www.sglang.io/blog) · [LMSYS 博客索引](https://www.lmsys.org/blog/)

## DeepInfer

closed PR 首屏 46 条，已早于主窗下界。定向窗口的默认分支 commits 和本次 releases 查询均返回空列表；所读范围内没有可登记的主窗变动。官方 README 提供基础设施项目与历史资料索引，相关技术文章正文仍留覆盖缺口。[closed PR 首屏](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [默认分支窗口提交](https://api.github.com/repos/deepseek-ai/DeepInfer/commits?per_page=100&since=2026-12-03T22%3A20%3A00Z&until=2026-12-04T22%3A20%3A00Z) · [发布查询](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [官方 README 原响应](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
