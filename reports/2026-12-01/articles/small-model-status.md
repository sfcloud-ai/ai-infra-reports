# 前沿小模型：SM100/SM103 默认 MHA 为 Phi 与 MiniLM 避开不支持的形状

11 月 30 日 11:51 合入的 SGLang #52653 修复 SM100/SM103 上的 MHA 默认后端选择。当时的 `trtllm_mha` 只覆盖部分 head dim。PR 举例，Phi-3-mini 和 Phi-3.5-mini 为 96，Phi-2 为 80，all-MiniLM-L6-v2 为 32。未覆盖形状可能在默认配置启动或首次请求时遇到缺内核的问题。[原 PR](https://github.com/sgl-project/sglang/pull/52653)

在这条默认 MHA 分支中，K/V 宽度不等时沿既有规则走 FA4。其余对称组合在 full 和 SWA 两套 head dim 都受支持时选择 `trtllm_mha`，否则按 FA4 的形状规则选择 FA4 或 Triton。显式指定后端及推测解码 top-k 大于 1 的选择不受这次默认分流影响。作者在 GB200 和 B300A 上分别用同一 Phi-3-mini 对照强制 FA4 与 Triton，报告 GSM8K 和输出吞吐。现有证据不足以给出跨模型的质量成本排序。上述模型的权重发布还需对应公告。[补丁与后端规则](https://api.github.com/repos/sgl-project/sglang/pulls/52653/files?per_page=100) · [作者的后端对照](https://github.com/sgl-project/sglang/pull/52653)
