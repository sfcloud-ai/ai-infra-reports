# 推理引擎每日变动：SGLang 对齐 Qwen4 的验证与 PP 提交状态行

## vLLM

CPU KV LRU 的回放见服务页，KDA 检查点见架构页，Inkling 2 E4M3 KV 与 Qwen 单卡 FP8 recipe 见硬件页。四项分别保留各自实现与对照条件。[LRU](https://github.com/vllm-project/vllm/pull/69540) · [KDA](https://github.com/vllm-project/vllm/pull/70664) · [E4M3 KV](https://github.com/vllm-project/vllm/pull/70581) · [单卡 recipe](https://github.com/vllm-project/vllm/pull/65021)

## SGLang

#51216 于北京时间 11 月 30 日 09:51 合入。Qwen4 推测解码的 fused verify 显式接收中间状态行索引，PP 提交按 request-pool row 取状态，padding 使用保留行 0。短卷积与 N-gram commit 使用同一批准备元数据。补丁增加 CPU 回归并调整既有 CUDA 和 NPU 测试 fixture。作者列出的设备与验证提交分别保留，目前没有 PP 吞吐或 SLO 的量化结论。MHA 默认后端的形状修复另见小模型页。[Qwen4 PR](https://github.com/sgl-project/sglang/pull/51216) · [状态行实现和测试](https://api.github.com/repos/sgl-project/sglang/pulls/51216/files?per_page=100) · [MHA PR](https://github.com/sgl-project/sglang/pull/52653)

**开放提案 #54094。** 在单个流水线阶段的 cache 模式下，同一命名空间中读取跨度相同的并发 full-KV 请求可复用一次 L3 读，并处理 owner、等待者与取消。作者使用 H20、Qwen3-0.6B、FA3、文件 L3 后端和 1,024-token 共享冷前缀。TP1 wait_complete 八客户端对照中，最后三批整批完成时延的中位数为 573.3 → 114.4 ms，计时包含 HTTP、恢复、prefill 与输出。独立提示词的负对照没有减少 L3 读。当前仍开放。[提案与作者对照](https://github.com/sgl-project/sglang/pull/54094) · [原始补丁](https://api.github.com/repos/sgl-project/sglang/pulls/54094/files?per_page=100)

## DeepInfer

官方已关闭 PR 首屏去重 32 条，未见主窗合入。项目 README 将这份开源发布限定为 DeepSeek-V4.1-Flash 的离线推理，并列出注意力 DP。open-infra README 是历史基础设施索引，尚未核到主窗新技术文章的原文与日期。[已关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [官方支持说明](https://api.github.com/repos/deepseek-ai/DeepInfer/readme) · [历史基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme)

## 列表和文章覆盖

vLLM 读两页、去重 200 条，SGLang 读三页、去重 300 条。两家列表到达 24 小时下界，72 小时分页、提交和发行版本仍有缺口。vLLM 官方归档中的部分具名项目只有索引。LMSYS 的 Iris 作者原文已取得，发布日期字段只有 11 月 30 日，无法用它确定主窗归属。[vLLM 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [SGLang 第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [vLLM 归档](https://vllm.ai/blog/archive) · [Iris 作者原文](https://www.lmsys.org/blog/2026-11-30-project-iris/)
