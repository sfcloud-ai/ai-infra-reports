# 推理引擎每日变动｜SGLang 1.0.0 与随后合入的 Ascend 缓存

## vLLM

主窗合入分别见 [KV 页借还 #71851](/ai-infra-reports/2026-12-06/model-serving-gpu/)、[RDNA3 prefill #72089](/ai-infra-reports/2026-12-06/hardware-status/)、[Qwen4 XPU #71866](/ai-infra-reports/2026-12-06/model-architecture-status/) 和 [int8 输出头 #63402](/ai-infra-reports/2026-12-06/small-model-status/)。closed PR 实读两页各 100 条，第二页越过主窗下界。默认分支主窗 48 个 commits，releases 仅读首屏 20 条且有下一页，文章范围亦有限。[closed PR 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [默认分支窗口](https://api.github.com/repos/vllm-project/vllm/commits?per_page=100&since=2026-12-04T22%3A20%3A00Z&until=2026-12-05T22%3A20%3A00Z) · [发布首屏](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [官方博客入口](https://vllm.ai/blog/archive)

## SGLang

v1.0.0 的 `published_at` 是北京时间 12 月 5 日 06:25:32。部分旧版会纠正或忽略的无效设置在本次修复中改为启动失败，部分无效请求改为入口 4xx。旧版弃用的选项被清理，受保护的管理路由需要专用 key，sgl-router 0.1.0 接替旧 gateway，Rust frontend 仍是默认关闭的实验选项。升级时应逐项核验启动参数、管理鉴权、router 参数和客户端的 4xx 处理。[原发布响应](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [v1.0.0 正式说明](https://github.com/sgl-project/sglang/releases/tag/v1.0.0)

北京时间 12 月 6 日 05:11:51 合入的 #47383 属随后独立事件。Ascend DSA 把 Host 页缓存与 HBM 驻留分别拆成 CKV512/KPE64，本地 attention TP 组共享 Host MemFabric，并保留 TP 发布栅栏。LIM 产生选中页与槽位，split CopySFA 将数据搬到有界 HBM 驻留区，需要配套 NPU 算子库。[Ascend 原 PR 与测试记录](https://github.com/sgl-project/sglang/pull/47383) · [Ascend 缓存、搬运与回归补丁](https://api.github.com/repos/sgl-project/sglang/pulls/47383/files?per_page=100)

作者历史 A3 同机试验采用 GLM-5.2 W4A8、BF16 KV、TP16/DP1、并发 16、64,000 输入／1,024 输出 token、C=12288。预热后两臂各跑五轮，每请求有 63,872 个缓存 token。split（cc121ece）与 combined（f94b5e73）的中位输出分别为 263.82 与 266.82 TPS。后续 allocator-fix 提交 0ea5775c1 的 289.9328 TPS 属独立试验。历史 P216/D212 与同机试验分别记录。这些数字均来自各自测试提交，最终合入 head 尚无同口径实测。[两套对照和各自提交](https://github.com/sgl-project/sglang/pull/47383)

SGLang closed PR 两页均读，第二页越过主窗下界。默认分支主窗 57 个 commits，发布只读首屏 20 条且有续页。SGLang 与 LMSYS 文章保留实际索引范围。[closed PR 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [默认分支窗口](https://api.github.com/repos/sgl-project/sglang/commits?per_page=100&since=2026-12-04T22%3A20%3A00Z&until=2026-12-05T22%3A20%3A00Z) · [发布首屏](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [SGLang 博客入口](https://www.sglang.io/blog) · [LMSYS 博客入口](https://www.lmsys.org/blog/)

## DeepInfer

closed PR 首屏 47 条，已越过主窗下界。实际 release 列表与主窗默认分支提交查询均返回空列表，所读范围内无可入选的主窗代码或版本事件。官方 README 为基础设施项目资料索引，完整文章仍留缺。[closed PR 首屏](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [默认分支窗口](https://api.github.com/repos/deepseek-ai/DeepInfer/commits?per_page=100&since=2026-12-04T22%3A20%3A00Z&until=2026-12-05T22%3A20%3A00Z) · [发布查询](https://api.github.com/repos/deepseek-ai/DeepInfer/releases?per_page=20) · [官方项目索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
