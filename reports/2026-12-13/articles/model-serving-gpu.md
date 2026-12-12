# 模型服务与 GPU 超配｜四张 H100 上的前缀缓存回放与 DSA 预取

## 前缀缓存开关怎样改变首 token 等待

NVIDIA 用 AIPerf 回放 25 条脚本购物旅程。vLLM 在四张 H100、TP4 上运行 Nemotron-3.5-Super-VL-120B-A12B-BF16。每个并发与开关组合各运行一次。[NVIDIA 原文](https://developer.nvidia.com/blog/serve-more-shoppers-at-once-scale-your-retail-ai-assistant-with-nvidia-nemotron/)

| 并发会话 | p50 TTFT，关闭 → 打开 | p95 TTFT，关闭 → 打开 | 输出吞吐，关闭 → 打开 |
| ---: | ---: | ---: | ---: |
| 16 | 598 → 302 ms | 1,572 → 834 ms | 358 → 512 token/s |
| 64 | 1,168 → 602 ms | 3,563 → 1,960 ms | 466 → 780 token/s |

64 并发开缓存时，约 60% 的提示 token 命中缓存。回放对应一个四卡服务实例和高重复提示，未测多模型驻留、显存超配或隔离。工程复测可固定请求顺序、长度分布和可用 KV，分别记录命中、首 token 尾延迟和整台服务机的输出吞吐。

![四张 H100、TP4 的脚本回放，每个并发与缓存开关组合各一次。16 并发 p50 TTFT 从 598 到 302 ms，64 并发从 1,168 到 602 ms。](assets/h100-replay.png)

## HiCache 先完成目标层加载，再广播 KV

SGLang #53317 修复 DSA prefill CP 的 cache layer split 路径。第一处竞态要求主机侧命中且目标层尚未恢复，纯 L1 命中不受影响。异步广播和同步回退都补齐目标层等待。第二处只把持久化 DeepGEMM MegaMoE 和 FlashInfer MegaMoE 稀疏层的下一层预取移到 MLP 之后，其他后端及稠密层沿用原顺序。作者在 GLM-5.3、ModelOpt NVFP4、8 张 B200、TP/EP/CP 均为 8 且启用 --enable-dsa-cache-layer-split 时，将 rank 0 的广播人为延迟 5,000 万 CUDA 周期，复现旧路径挂起。DeepGEMM 压测的修复组记录 118 个 prefill 批次、约 376 万新 token，无挂起或 CUDA 错误。该测试的 DeepGEMM 配置还需 #53284 恢复 STANDARD TopK 路由，HiCache 顺序修复本身没有此依赖。延迟仅用于测试。[PR #53317](https://github.com/sgl-project/sglang/pull/53317) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/53317/files?per_page=100)

四类跨仓发现各读两页，共 160 行、148 个不同仓库，10 行返回的 pushed_at 在主窗之外，每类仍有第三页。检索列表作为线索。[显存首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-11T22%3A20%3A00Z..2026-12-12T22%3A20%3A00Z&sort=updated) · [显存第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-11T22%3A20%3A00Z..2026-12-12T22%3A20%3A00Z&sort=updated) · [调度首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-11T22%3A20%3A00Z..2026-12-12T22%3A20%3A00Z&sort=updated) · [调度第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-11T22%3A20%3A00Z..2026-12-12T22%3A20%3A00Z&sort=updated)
