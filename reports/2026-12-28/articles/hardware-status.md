# B300 验证草稿词元，为什么选宽度 4？

## 小批次也要给计算单元分到工作

在 B300 上验证推测解码的候选词元时，GDN 内核沿 V 维切块。以批量 N 为 1、值头数为 48 为例，分块宽度 BV 为 32 时只有 192 个线程块。把宽度缩到 4，线程块数增至原来的八倍，能让更多计算单元同时接到任务。[PR #61140](https://github.com/sgl-project/sglang/pull/61140) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/61140/files?per_page=100)

作者在 SM103、Triton 3.9 上还试过宽度 8 和 16。浮点归约顺序的微小变化足以让贪心生成走向不同结果。宽度 4 与 32 的对照中，72 组内核组合和 15 个端到端贪心请求均逐位一致。

## 哪些请求会走窄分块？

#61140 要求非树形 GDN 目标验证、K 和 V 宽度均为 128、BF16 输入及 FP32 状态。无损元组验证只在 N 为 1–8 时选宽度 4，稠密中间状态验证放宽到 1–64。树形验证、FP32 输入或 BF16 状态仍用宽度 32。

## 服务增幅随并发变化

单张 B300 上运行 Qwen3.8-27B-NVFP4 和 DFlash2，草稿块长 8，开启 CUDA Graph 和无损元组缓存，贪心生成 128 个词元。作者按 ABAB 交替运行，两个版本各取两次均值。并发 1、2、4、8 时，端到端吞吐分别提高 6.04%、5.04%、1.96%、2.63%。线程块数量的变化不能直接换算成服务收益。

四类跨仓检索各查两页，160 行涉及 145 个仓库，27 行推送时间在窗口外，各类仍有下一页。[计算第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-26T22%3A20%3A00Z..2026-12-27T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-26T22%3A20%3A00Z..2026-12-27T22%3A20%3A00Z&sort=updated) · [数据通路第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-26T22%3A20%3A00Z..2026-12-27T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-26T22%3A20%3A00Z..2026-12-27T22%3A20%3A00Z&sort=updated)
