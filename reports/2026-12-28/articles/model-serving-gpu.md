# 请求被抢占过，下一轮还能复用解码状态吗？

## 抢占之后，结束时再查一次

多轮会话中，上一轮生成的回答会成为下一轮输入。如果请求中途被抢占，恢复后正常生成完毕，旧逻辑仍会因为抢占记录而跳过结束时的解码检查点。设备缓存一旦被淘汰，下一轮就可能需要重算这段回答。

vLLM #77526 让调度器在结束时向 Core 查询已实际生成且仍有效的缓存状态，排除块内重算的预填充输入。沿用 #69873 的结束路径和 #75456 的状态校验，能否保存取决于查到的结果。[PR #77526](https://github.com/vllm-project/vllm/pull/77526) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/77526/files?per_page=100)

作者给出的场景采用 OffloadingConnector 和默认的按计算触发写入，offload_prompt_only=False、prefix_cache_retention_interval=0。按抢占触发的模式仍省略已完成请求的循环状态。部署时可主动驱逐设备副本，分别记录下一轮的主机命中量、重算量和首词元延迟。此次改动没有给出恢复耗时的降幅。

## 跨节点写 KV，目标地址按哪一端算？

Kimi-K3.1 的预填充端用 PP8 × TP1 时，每张卡只持有部分层。按块在外的布局写到 TP8、DCP8 解码端时，两端每个块的跨度不同。#75239 让 MoRIIO WRITE 按目标布局定位远端块，避免沿用本地步幅写错位置。解码端的 DSpark 草稿复制层保持完整，不按 DCP 拆分词元。写入端还要逐层判断头的映射方式，让 GQA 草稿层按目标秩分发各自的 KV 头，避免误用主模型的 MLA 复制规则。[PR #75239](https://github.com/vllm-project/vllm/pull/75239) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75239/files?per_page=100)

在同一 MI355X 节点做饱和冷预填充，作者测得 PP8 × TP1 每秒处理 2.56万–2.94万输入词元，TP8、DCP8 对照为 2.22万–2.51万。作者在同一对节点上另测一组预填充配一组解码的 AgentX 服务，每档 900 秒，输出按 16 张 GPU 折算。解码采用 synthetic 模式，模拟接受长度为 3.363，实际模型的自然接受长度仍待测。在相近交互速度下，并发 16–64 的每卡输出吞吐为对照的 1.06–1.12 倍，并发 128 时降到 0.96 倍，两组都已受解码限制。作者注明未跑 Buildkite。

显存与调度的跨仓检索均有后续页。[显存第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-26T22%3A20%3A00Z..2026-12-27T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-26T22%3A20%3A00Z..2026-12-27T22%3A20%3A00Z&sort=updated) · [调度第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-26T22%3A20%3A00Z..2026-12-27T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-26T22%3A20%3A00Z..2026-12-27T22%3A20%3A00Z&sort=updated)
