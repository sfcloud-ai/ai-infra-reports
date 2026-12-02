# 模型服务与 GPU 超配：DFlash 草稿 KV 环接入 FA3 与 NIXL

## 草稿环如何在预填充与解码之间延续

SGLang #48842 于北京时间 12 月 1 日 14:23 合入。此前这条 FA3 与 NIXL 拆分部署路径的草稿 KV 容量随目标 KV 容量增长，即使草稿模型只做滑窗注意力。补丁沿用上游的请求私有环与分配生命周期，FA3 通过分页行和共用的注意力元数据读取草稿。窗口前移时复用旧物理行，逻辑 token 位置继续增长，目标模型 KV 仍保留完整历史。[原 PR 与作者说明](https://github.com/sgl-project/sglang/pull/48842) · [实际补丁](https://api.github.com/repos/sgl-project/sglang/pulls/48842/files?per_page=100)

预填充交给解码时，NIXL 携带 `DRAFT_RING`、`REQUEST_ROW` 和各请求的逻辑窗口下界。接收侧检查物理行数、缓冲区布局和 attention TP。两端必须显式启用。分页 MHA 草稿环要求两端 attention TP 一致，当前组合不支持 attention DP、CP、DCP、host KV receive、unified memory、外部草稿窗口大小参数及 NIXL KV checksum。[传输与启动检查](https://api.github.com/repos/sgl-project/sglang/pulls/48842/files?per_page=100)

## 分开核算目标 KV 和草稿 KV

作者用 GLM-5.3-Flash 和 DFlash2，P/D 各用 4 张 H200，目标与草稿 KV 均为 FP8，DFlash 块大小 8、模型草稿窗 2,048 token。解码侧 TP4/EP4 时，每 GPU 草稿环约 0.85 GiB、目标 KV 约 28.38 GiB，两项为启用时的分项分配。原文给出单机八卡复现。名义输入 4K、输出 2K 的 A/B 使用固定请求，实测缓存命中 96.13%，以 real-draft-token 模式模拟提交长度 6；每配置跑两次，各取吞吐较高的一次。开启草稿环后，输出吞吐在并发 8 变化 +0.52%，并发 32 变化 −0.48%。[作者的分配表与 A/B](https://github.com/sgl-project/sglang/pull/48842) · [目标模型固定卡片](https://huggingface.co/zai-org/GLM-5.3-Flash-BF16/raw/f9fed3bbc82291073373d67452e9f25317ef7577/README.md)

做多模型或多租户容量估算时，分别记独立权重与草稿权重、目标和草稿 KV、通信缓冲、算子工作区、CUDA Graph 与安全余量。当前证据解释的是草稿 KV 容量和这组 A/B，尚缺共享权重、抢占、租户隔离、OOM 与生产尾延迟对照。

## 跨仓发现的实际范围

显存、调度、计算和数据路径各读两页，共 160 行、148 个不同仓库，26 行的返回推送时间落在主窗外。四类第二页均有下一页。仓库推送时间用于筛选线索，确定事件仍需要对应提交或正文。[显存](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-11-30T22%3A20%3A00Z..2026-12-01T22%3A20%3A00Z&sort=updated) · [调度](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-11-30T22%3A20%3A00Z..2026-12-01T22%3A20%3A00Z&sort=updated) · [计算](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-11-30T22%3A20%3A00Z..2026-12-01T22%3A20%3A00Z&sort=updated) · [数据路径](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-11-30T22%3A20%3A00Z..2026-12-01T22%3A20%3A00Z&sort=updated)
