# 推理引擎每日变动：SGLang 向 Dynamo 报告 KVCR 驻留

## vLLM

本期的 SDSA 工作区、gfx950 单 wave KV 写入、AMD FP8 配方见各专题。closed PR 读两页，第二页达到主窗下界且仍有续页，72 小时回看和 release、commit 未查全。官方博客原件中 Ariadne 缺可核定的精确时刻，只留线索。[SDSA 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71276/files?per_page=100) · [KV 写入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/70540/files?per_page=100) · [AMD 配方](https://api.github.com/repos/vllm-project/vllm/pulls/68682/files?per_page=100) · [closed PR 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [官方博客](https://vllm.ai/blog/archive)

## SGLang

SGLang #52402 于北京时间 12 月 4 日 02:57 合入。启用 `publish_inventory` 后，由 KVCR 在页真正存入或移出 DRAM 时发事件，框架的 GPU 和 host 页所有权仍独立。通常在全部 attention TP×CP 分片驻留后才宣布存入，任一分片掉页即宣布移除。启用 `share_replicated_kv` 时，存入由写入者驻留触发。Dynamo 通过可发现的事件源接收并维护库存。[原 PR 与实验](https://github.com/sgl-project/sglang/pull/52402) · [驻留和分片汇合补丁](https://api.github.com/repos/sgl-project/sglang/pulls/52402/files?per_page=100)

作者的 B200、Dynamo 1.8.0 跨 worker 回载在 rebase 前，涉及 Qwen3-32B 和 DeepSeek-V2-Lite。rebased head 上的另一次验证用 Qwen3-4B TP2 单引擎，核对三条约 7.1K-token prompt 的完整页驻留公告与哈希。其中一条回载后的 greedy 输出不同，关闭 publish_inventory 时也出现相同差异，作者归因于 TP2 下分数接近时的选择差异。这两组验证的版本与拓扑各自成立。启动前的旧驻留、序列断档、仅 decode 侧 offload 会留下不可见库存。当前接收方限 Dynamo 状态代理。[两组验证及库存边界](https://github.com/sgl-project/sglang/pull/52402)

SGLang closed PR 已读三页，第三页达到主窗下界，局部逆序及续页仍在。SGLang 和 LMSYS 已存索引，Ergo 属冻结历史里的发布，Paged Experts 在本次索引只有日历日，正文窗口未查齐。[closed PR 第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [SGLang 博客索引](https://www.sglang.io/blog) · [LMSYS 文章索引](https://www.lmsys.org/blog/)

## DeepInfer

本次官方 closed PR 列表 46 项，窗内合入为零。官方历史基础设施索引已读，技术文章正文范围仍不完整。[DeepInfer 官方 closed PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [官方基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme)
