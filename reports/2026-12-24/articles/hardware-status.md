# 四张 GB300 上，Mistral 5 的一次专家归约省了多少时间？

Mistral 5 的路由专家完成计算后，要跨张量并行分片汇总结果，再做 RMSNorm。vLLM #76066 在 Blackwell Ultra 的 NVIDIA 路径中把 TP AllReduce 和 RMSNorm 合成一次调用。按作者说明，只有 TP 大于 1，且 allreduce_rms_fusion 已启用、融合路径可用时才走这条路，否则回退。[PR #76066](https://github.com/vllm-project/vllm/pull/76066) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/76066/files?per_page=100)

## 从单次调用算起

作者用四张 GB300、TP4、FlashInfer mnnvl 和 64 层 CUDA Graph，采用 256 MiB L2 刷新，计时 50 次。融合段各组单次调用加速 3.1 至 4.5 倍。其中 Flash latent 一组隐藏维度 1,536、M 为 16，原路径每次 22.59 微秒，融合后 5.50 微秒，相差 17.09 微秒。

如果有 72 层顺次各调用一次且形状相同，按这行差值估算，每步约省 1.23 毫秒。这个乘法没有计入其他算子或通信重叠。部署前要按真实批量统计调用次数，再对照首字延迟和逐词间隔。

## 其他卡型要分开查

[GB200 策略补丁](https://api.github.com/repos/vllm-project/vllm/pulls/76631/files?per_page=100)所对应的作者对照使用四张 GB200、TP4、三枚 MTP 草稿。其中 vLLM bench forward 用真实权重和模型自身路由器、随机词元 ID 和清零的缓存，每组两次，不能当成 B200 实测。[B300 策略补丁](https://api.github.com/repos/vllm-project/vllm/pulls/76945/files?per_page=100)涉及 15 项策略替换，需特别检查低于 0.7.8 的 FlashInfer 兼容性。两处都不能套用 GB300 的单次加速比。

[数据通路第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-22T22%3A20%3A00Z..2026-12-23T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-22T22%3A20%3A00Z..2026-12-23T22%3A20%3A00Z&sort=updated) · [NVIDIA 技术文章目录](https://developer.nvidia.com/blog/recent-posts/)。仓库检索仍有续页，目录所见首条日期为 12 月 18 日。
