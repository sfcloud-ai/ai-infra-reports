# 抢占时把 KV 写到哪里，主机满了又该先删哪份？

当多个请求争用同一块 GPU 时，抢占能腾出设备空间，但要继续生成，还得找回算过的状态。vLLM #77597 和 SGLang #57437 分别处理写回和回收两个环节。

## vLLM 把写回时机交给分层卸载

原先只有 CPU 卸载路径支持 on_preemption。#77597 让 TieringOffloadingSpec 也能在发生抢占时，将已完成的 KV 块写往可写的文件、对象或键值存储。只读 P2P 层可以共存，可写 P2P 仍要求 on_compute，不能等到抢占才写。[PR #77597](https://github.com/vllm-project/vllm/pull/77597) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/77597/files?per_page=100)

如果很少发生抢占，推迟写回有机会少搬一些数据。但突发抢占可能把原本分散的写入集中到同一时刻。调整超配比时，建议固定长短请求比例，分别记录二级存储排队时间、恢复到首个输出的等待和实际重算量。

## SGLang 先找重复的主机副本

HiCache 写回模式下，Mamba 状态回载后可能同时占用设备槽和主机槽。旧的主机淘汰逻辑跳过设备驻留状态，可能留下重复副本，却把祖先节点仅有的状态删掉。[PR #57437](https://github.com/sgl-project/sglang/pull/57437) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/57437/files?per_page=100)

新路径先从最近使用的设备状态查起，跳过排队写入、锁定及尚未稳定的副本，暂缓处理即将降级的状态。只释放可回收的主机槽，保留设备端的最近使用顺序。仍有缺口才进入普通淘汰。作者在 CPU 上验证释放的是哪个槽，GPU 服务吞吐仍需另测。

## 检索范围

显存、调度、计算和数据通路各查两页，共 160 行、144 个仓库，19 行推送时间在主窗外。四组都还有续页。[显存1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-24T22%3A20%3A00Z..2026-12-25T22%3A20%3A00Z&sort=updated) · [显存2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-24T22%3A20%3A00Z..2026-12-25T22%3A20%3A00Z&sort=updated) · [调度1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-24T22%3A20%3A00Z..2026-12-25T22%3A20%3A00Z&sort=updated) · [调度2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-24T22%3A20%3A00Z..2026-12-25T22%3A20%3A00Z&sort=updated) · [计算1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-24T22%3A20%3A00Z..2026-12-25T22%3A20%3A00Z&sort=updated) · [计算2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-24T22%3A20%3A00Z..2026-12-25T22%3A20%3A00Z&sort=updated) · [数据通路](/ai-infra-reports/2026-12-26/hardware-status/)
