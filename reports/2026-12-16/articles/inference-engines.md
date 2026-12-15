# 推理引擎｜vLLM 合并解码内核，SGLang 串联两段草稿

## vLLM

12 月 15 日（UTC）合入的 #65717 在纯解码时把 RoPE 和 KV 写入并到 AITER 的 MLA 查询处理，每层由两次启动减为一次。需要 gfx950、匹配的调优配置及 AITER #7458。作者在 64 token 的解码步中量到相关内核合计从 568 降至 285 微秒，整步还要运行其他算子。[PR #65717](https://github.com/vllm-project/vllm/pull/65717) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/65717/files?per_page=100)

在 8 张 MI355X 上运行 Kimi-K2.6-MXFP4、TP8、FP8 KV，作者在同一节点、同一容器内对照 #64560（91c8120000）和本次改动（38672436d6），每个配置只跑一次，报告输出吞吐提高 0.8% 至 2.6%。后续提交修改了启用条件与交接方式，所用 AITER 未含 #7458 时仍走 #64560 的原路径。测试包括 1k 输入、1k 输出并发 16、64、128，以及 1k 输入、8k 输出并发 64。缓存分层的另一组测试见[模型服务页](/ai-infra-reports/2026-12-16/model-serving-gpu/)。

## SGLang

12 月 14 日 22:28 UTC 合入的 #55468 先用原生 MTP 提出首个词元，再用双锚点 DFlash2 补齐草稿。验证阶段仍由目标模型决定接受长度。需要单列草稿 KV 池、图捕获和验证开销。[PR #55468](https://github.com/sgl-project/sglang/pull/55468) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55468/files?per_page=100)

作者在 B300 上以 TP1 运行 RadixArk Qwen4-35B-A3B-NVFP4 和 Piggy12 草稿，设置 8 个草稿 token，草稿缓存用 BF16，关闭 radix。64 道 GSM8K、贪心解码、批量 1 的冒烟测试中，无投机用时 42.3 秒，草稿端使用 FlashInfer 和 trtllm_mha 分别用时 24.9 与 21.6 秒。高并发下还需观察接受长度、排队和缓存压力。

## DeepInfer

关闭 PR 首页跨过主窗下界，未独立查全提交和发行列表。基础设施 README 可读，链接未逐篇核验。[PR 列表](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [文章目录](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)

## 发布和官文检查

vLLM、SGLang 均读到关闭 PR 第二页，发行列表各读 20 条，未见主窗内的新发行。上述合入仍需按实际发行标签核对。两仓默认分支的提交未逐项查全。[vLLM 第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [vLLM 发行](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [SGLang 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [SGLang 发行](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20)

vLLM、SGLang、LMSYS 的博客和备用入口读取均中断，无法判断有无新文章。[vLLM](https://vllm.ai/blog/archive) · [备用订阅](https://vllm.ai/blog/rss.xml) · [SGLang](https://www.sglang.io/blog) · [备用入口](https://sglang.io/blog) · [LMSYS](https://www.lmsys.org/blog/) · [备用订阅](https://www.lmsys.org/blog/index.xml)
