# 滑窗之外的缓存，为什么要在预填充结束时就回收？

## vLLM

本期按北京时间 12 月 21 日 06:20 至 22 日 06:20 合入 main 的记录计入。[关闭请求一](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [关闭请求二](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [发行列表](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20)分开核查，合入不代表已打包发布。跨节点 NIXL 描述符和取消时的缓冲管理见[模型服务页](/ai-infra-reports/2026-12-22/model-serving-gpu/)。#64504 与 #74773 的分页记录未能核实合入时刻，未列为本期事件。

[部署配方文章](https://vllm.ai/blog/2026-12-21-vllm-sr-recipes)正文只标 12 月 21 日，[RSS](https://vllm.ai/blog/rss.xml)的 pubDate 为当日 00:00 GMT。多篇条目时间同为午夜，不能据此确定实际上线时分。

## SGLang

滑动窗口注意力只需要最近一段历史。此前请求完成预填充后，完整提示占用的滑窗缓存行还要等到第二步解码才开始回收。并发长请求会提前填满按窗口大小规划的池，挤小预填充批次，还可能迫使调度器撤回请求。[PR #52714](https://github.com/sgl-project/sglang/pull/52714) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/52714/files?per_page=100)

#52714 将回收时点提前到预填充完成。条件是禁用 radix cache、没有前缀共享，且树缓存支持滑窗。共享前缀的行为保持不变。复测时可固定提示长度分布和并发，记录预填充批量、撤回次数及各数据并行组等待时间。

[关闭请求一](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发行列表](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20)另行核查。#59662 缺少可用补丁，未入选。[SGLang 博客](https://www.sglang.io/blog) · [LMSYS 博客](https://www.lmsys.org/blog/)所读列表首项分别标 12 月 18 日和 16 日，后者依据内嵌文章路径。

## DeepInfer

检查了[关闭请求首页](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [文章索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)。独立发行、文章正文和默认分支提交没有查全。三家引擎的关闭请求列表都已读到主窗下界，不能由此排除直接提交或遗漏的文章。
