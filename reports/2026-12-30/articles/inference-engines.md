# 推理引擎每日变动：解码回退要留几行，专家扩容会停多久？

北京时间 12 月 29 日 06:20 至 30 日 06:20，三家开放与关闭 PR 均按更新时间翻至窗口下界或末页。动态列表跨页有重复，无法保证没有漏项。下文两项合入均未确认进入稳定版。

## vLLM

解码端回退一个词元时，重算还会用到前一行。DeepSeek V4.1 在不做推测解码、提示长度 N 为偶数时，N−1 为奇数，重算该位置需要 N−2 对应的压缩状态。原来尾长设为 1 时可能一行也没留下。

12 月 29 日 15:36 UTC 合入的 [#78697](https://api.github.com/repos/vllm-project/vllm/pulls/78697)（06d3f129）[按是否配置推测解码或 KV 传输决定尾长](https://api.github.com/repos/vllm-project/vllm/pulls/78697/files?per_page=100)。GB300 经 NIXL 传输，预填充上下文并行度为 2、解码为 1，关闭推测解码时，长度 128、256、2052 的保存行数从零变为八，相对误差归零。应继续在奇偶长度和分片边界对照单机重算，当前结果只验证数值正确性。

核对[开放 PR](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=open) 12 页、[关闭 PR](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) 2 页和[提交](https://api.github.com/repos/vllm-project/vllm/commits?per_page=100) 2 页。[发布列表](https://api.github.com/repos/vllm-project/vllm/releases?per_page=5) 最新为 12 月 25 日 v0.36.0。[博客](https://vllm.ai/blog/archive) 中 [TPU](https://vllm.ai/blog/2026-12-30-vllm-omni-torchtpu) 标注 12 月 30 日，[MAGI-2](https://vllm.ai/blog/2026-12-29-magi2-day0)、[MiniCPM](https://vllm.ai/blog/2026-12-29-minicpm-o-5-5) 和 [vime](https://vllm.ai/blog/2026-12-29-vime-v0-4-0) 标注 29 日，缺带时区的具体时刻，未作为窗口内新事件。

## SGLang

扩容要等新节点准备连接，原节点能否继续出词？12 月 29 日 06:22 UTC 合入的 [#45560](https://api.github.com/repos/sgl-project/sglang/pulls/45560)（9d91aa7e）把 [NIXL 连接准备](https://api.github.com/repos/sgl-project/sglang/pulls/45560/files?per_page=100) 放到后台，复用原节点解码图，等到前向边界再接纳新节点。最后接纳这一步仍需同步暂停。

DeepSeek-V3 FP8 使用 Mooncake PG 和 NIXL EP，H100 80GB 从四节点加至五节点，EP32 扩至 40。128 条长流叠加每秒八个短请求，相比同步方案，最长输出间隔从 36.21 降至 1.37 秒，发起至就绪从 51.08 降至 24.37 秒，期间输出从每秒 9.5 升至 806 个词元。最长间隔与请求失败率要分别验收，尤其要补测超时和扩容失败后的恢复。

核对[开放 PR](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=open) 13 页、[关闭 PR](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) 3 页和[提交](https://api.github.com/repos/sgl-project/sglang/commits?per_page=100) 2 页。[发布列表](https://api.github.com/repos/sgl-project/sglang/releases?per_page=5) 最新为 12 月 22 日 v1.0.1。[自站博客](https://www.sglang.io/blog) 最新可见 12 月 23 日，另读 [LMSYS 上的 MAGI-2 文章](https://www.lmsys.org/blog/2026-12-29-magi-2-day0-support/)，标注 12 月 29 日，缺时区，无法据此确定权重提交时间。

## DeepInfer

张量并行填充后，logits 宽度可能超过掩码能表示的范围，导致静态内核签名不匹配。12 月 29 日 14:38 UTC 提交的 [#447](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls/447)（在审，分支头 35c1ed17）[按有效宽度切片](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls/447/files?per_page=100)。每列掩码覆盖 32 位，取列数乘 32 与 logits 宽度中的较小值，保留行步幅和尾列，空行或零宽直接返回。

目前只用主机替身核验，未在 CUDA 或 950DT 编译实测。应在实际后端分别测连续与跨步视图、混合行掩码和尾列。[开源说明](https://github.com/deepseek-ai/DeepInfer) 限于 DeepSeek-V4.1-Flash 离线推理，硬件为 SM100 或 aarch64 主机配 Ascend 950。在线服务还需 KV 系统、预填充解码分离与负载均衡。

[开放 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=open) 首页面含 100 条，已越过下界，[关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) 共 53 条。[发布列表](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=5) 为空，12 条[提交](https://api.github.com/repos/deepseek-ai/DeepInfer/commits?per_page=100) 最新为 12 月 16 日。[DeepSeek 动态](https://www.deepseek.com/news/) 首项为 9 月 10 日，在[基础设施索引](https://github.com/deepseek-ai/open-infra-index) 可见范围内未找到窗口内技术文章。
