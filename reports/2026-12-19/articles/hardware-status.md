# 硬件｜Rubin 核对专家交换，Ascend 测量路由算子延迟

## Rubin 验证专家换位后能否算出相同结果

专家负载不均时，一种做法是重新安排每个物理位置上存放的专家。vLLM 为 SM107 的 FlashInfer CuTeDSL MegaMoE 接入专家负载均衡。它按物理专家编号原位搬移打包权重和对应的缩放数据，避免路由已经更新、权重仍留在旧位置。[PR #71844](https://github.com/vllm-project/vllm/pull/71844) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71844/files?per_page=100)

作者在 Rubin 上用两路专家并行，分别交换 NVFP4 和 MXFP4 专家，交换前后的输出完全一致。这组测试使用 Python 源码 f07d508、FlashInfer 0.7.6 和来自 3c944dca5 的 vLLM 原生二进制。另一次 CPU 准入测试专门检查是否要求固定专家并行组。更新后的测试在 f07d508 的适配器上失败，修正至 2f517a6 后整份测试文件通过。前面的 Rubin 交换实验仍对应 f07d508。

该后端要求固定专家并行组，不支持弹性改变组规模，也不支持 reload_weights。验收时应分别核对映射、打包权重和缩放数据。单卡测试无法覆盖跨卡交换，此处也没有 SM107 的吞吐增幅。

## Ascend 把规划和搬运移出推理关键路径

vLLM Ascend 的技术文章把异步再平衡分成三部分。STAIR 决定专家放置，HIXL 按原生 FRACTAL_NZ 格式搬运权重，推理侧则把门控和专家位置映射合并执行。评估时要分别记录规划周期、搬运对通信带宽的占用，以及推理算子节约的时间。[Ascend 技术原文](https://vllm.ai/blog/2026-12-18-vllm-ascend-eplb)

在 Atlas A3、CANN 9.2.0 上，作者对 1 至 8,192 行输入取 25 次 NPU 图重放的中位数，融合后算子延迟降低 37.0% 至 80.7%。这个区间只覆盖算子，无法据此计算整机吞吐，也不能与 Rubin 的输出一致性直接比较。

页面只列 12 月 18 日。本期按[官方 RSS](https://vllm.ai/blog/rss.xml)同一链接的 pubDate 归窗，不据此断定网页实际上线的时分。官网列表返回 HTTP 200 后读取超时，其他文章仍可能漏查。
