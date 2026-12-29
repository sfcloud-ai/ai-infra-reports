# 推理引擎每日变动：vLLM 修复分片位置编码，SGLang OCR 吞吐与等待分化

核查窗口为北京时间 12 月 28 日 06:20 至 29 日 06:20。以下两项代码已合入，尚未确认进入稳定发行版。三家均未查全开放 PR。

## vLLM

一个 token 在当前分片没有缓存槽位，仍需要正确的位置编码。12 月 28 日合入的 [#64520](https://api.github.com/repos/vllm-project/vllm/pulls/64520)（0b08d3e7）修复 DCP 下 MLA 融合内核提前退出的问题。[新内核](https://api.github.com/repos/vllm-project/vllm/pulls/64520/files?per_page=100)对所有 token 旋转 q_pe 和 k_pe，槽位为 -1 时只跳过 KV 写入。

两张 H100 上用 DeepSeek-Coder-V2-Lite-Instruct，TP2、DCP2，三组都开启 Inductor 图分区。GSM8K 全部 1319 题，每题五个示例，贪心解码。关闭融合时准确率 77.1%，旧融合为 1.5%，修复后为 78.1%。这组落差暴露正确性风险，修复后比关闭融合高一个百分点不足以证明普遍能力提升。新内核回归另在 L40S 上运行。升级前应保留关闭融合的对照，用分片交界和填充样例分别检查位置编码与缓存写入。

本次查阅[发布列表](https://api.github.com/repos/vllm-project/vllm/releases?per_page=5)前五项、[主线提交](https://api.github.com/repos/vllm-project/vllm/commits?per_page=100)一页和[关闭 PR](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed)两页，开放 PR 未查全。[博客归档](https://vllm.ai/blog/archive)中，[Ascend 插件文章](https://vllm.ai/blog/2026-12-28-vllm-ascend-hardware-plugin)与 [MAGI-2 文章](https://vllm.ai/blog/2026-12-29-magi2-day0)分别标注 12 月 28 日和 29 日，缺带时区的发布时间。后者的量化实测见模型与架构篇。

## SGLang

批量归档更关心每秒能处理多少页，交互识别还要看用户等下一块文本要多久。12 月 28 日合入的 [#61019](https://api.github.com/repos/sgl-project/sglang/pulls/61019)（d853bb7e）在 DeepSeek-OCR-2 的 NVIDIA BF16 路径上，按局部裁剪数分组复用 SAM ViT-B 和 Qwen2 编码器的计算图。同时传输 uint8 像素，在 GPU 用 256 项表归一化，原始像素字节数降至 float32 的四分之一。

单张 H100 80GB、并发 32，回放 512 页 olmOCR-bench，每组两轮。非流式稳态从每秒 4.152 页升至 5.148 页，流式从 4.124 页升至 5.137 页，流式块间 P95 却从 5.1 毫秒增至 7.0 毫秒。质量检查只覆盖其中 291 页的 1190 条规则，排除数学规则，不能推算全部页面的准确率。

[两项优化](https://api.github.com/repos/sgl-project/sglang/pulls/61019/files?per_page=100)应分别开关，按业务设置页吞吐、规则通过率和块间等待门槛。现有组合结果不能全部归给图回放，也不能直接套用到初代 OCR、其他卡或其他并发。

核查了[发布列表](https://api.github.com/repos/sgl-project/sglang/releases?per_page=5)前五项、[提交](https://api.github.com/repos/sgl-project/sglang/commits?per_page=100)两页、[关闭 PR](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed)三页，开放 PR 未查全。[自站博客](https://www.sglang.io/blog)最新可见文章是 12 月 23 日的 Tencent Hy4.1-flash。另核对了 [LMSYS 上的 MAGI-2 技术文章](https://www.lmsys.org/blog/2026-12-29-magi-2-day0-support/)，具体配置见模型与架构篇。

## DeepInfer

[发布列表](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=5)为空，[12 条提交](https://api.github.com/repos/deepseek-ai/DeepInfer/commits?per_page=100)中最近一条为 12 月 16 日，已读范围未见窗口内合入。查阅了 [53 条关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed)，其中 SM90 提案 #411 已关闭且未合入。开放 PR 未查全，不能据此排除仍在开发的工作。

[项目说明](https://github.com/deepseek-ai/DeepInfer)列出 DeepSeek-V4.1-Flash 离线路径，硬件为 SM100 或 aarch64 主机搭配 Ascend 950。KV 系统、分离与负载均衡还需配套，部署前应分别核对。所查[基础设施文章索引](https://github.com/deepseek-ai/open-infra-index)未见窗口内技术文章。
