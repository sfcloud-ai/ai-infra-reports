# 一张 B60 怎样装下 30B 模型的专家权重？

每层有 128 个专家，如果设备只能留住其中 24 个，剩余权重放在哪里？SGLang 在 Intel XPU 上把专家权重放进主机存储，按路由结果换入设备。作者用单张 24 GB Arc Pro B60 运行 BF16 的 Qwen3-30B-A3B，主机权重存储占 55 GiB，每层驻留 24 个专家是这次自动配置的结果。XPU 路径尚未启用预复制。[PR #55740](https://github.com/sgl-project/sglang/pull/55740) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55740/files?per_page=100)

部署时要分别给主机权重、设备常驻专家、KV 和临时缓冲留空间。若两种模型轮流抢占同一张卡，应记录换入字节数和请求尾延迟，检查两套状态同时占用时是否还有余量。单模型能够运行，还回答不了这些问题。

## 跨节点读到一半，原来的页能不能复用？

Supernode 从树上移除键时，其他节点可能还在读那块 GPU 内存。#61539 按物理池和槽位跟踪读者，在读者退出前阻止复用。这样能避免新数据覆盖旧前缀，代价是这些槽位暂时无法分给新请求。[PR #61539](https://github.com/sgl-project/sglang/pull/61539) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/61539/files?per_page=100)

另一类故障发生在传输途中。#61540 预先检查存储副本能覆盖哪段对端前缀。对端读取失败时，只补读有副本的失败区间，后缀继续传输。可在压测中分别注入慢读和断连，观察等待回收的槽位数与补读延迟。[PR #61540](https://github.com/sgl-project/sglang/pull/61540) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/61540/files?per_page=100)

跨仓检索覆盖显存和调度各两页，均有后续页。[显存第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-25T22%3A20%3A00Z..2026-12-26T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-25T22%3A20%3A00Z..2026-12-26T22%3A20%3A00Z&sort=updated) · [调度第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-25T22%3A20%3A00Z..2026-12-26T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-25T22%3A20%3A00Z..2026-12-26T22%3A20%3A00Z&sort=updated)
