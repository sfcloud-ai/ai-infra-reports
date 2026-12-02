# 模型服务与 GPU 超配：ROCm 主机页预算与 PP 的 CPU KV 块

## ROCm 启动时核算空闲 GTT

SGLang #54612 于北京时间 12 月 2 日 17:57 合入。在使用 `hipHostMalloc` 且确实计入 GTT 的 HiCache 主机池上，代码在各卡可读值中取最小空闲 GTT，并与适用的 amdgpu TTM 上限取小，再按本机 rank 分配。采样在现有 barrier 之后、本地 rank 固定页之前，每 rank 继续保留 4 GiB。已注册的共享页及其他分配器有不同记账路径。[原 PR 与分配器对照](https://github.com/sgl-project/sglang/pull/54612) · [预算补丁](https://api.github.com/repos/sgl-project/sglang/pulls/54612/files?per_page=100)

作者在 MI355X 节点的固定页探针中让两个进程各持有 400 GB，第三个进程再申请 400 GB 失败，改为 250 GB 成功。这组数值来自分配探针，且未跑 GTT 低于 TTM 上限时的完整 Kimi-K3.1 服务启动。一次采样无法为之后进入的服务预留容量。[作者探针与未测范围](https://github.com/sgl-project/sglang/pull/54612)

## 不等层数的流水线共享一套 CPU KV 块口径

vLLM #69348 于 12 月 2 日 19:05 合入。此前 scheduler 参照第 0 阶段估算 CPU 池，每个 worker 按本阶段算块大小。流水线切成不同层数时，这些数字可能不一致。新版本统一按最大阶段的每块字节数，较小阶段会留下填充空间。PP=1 沿用原行为。[原 PR 与作者对照](https://github.com/vllm-project/vllm/pull/69348) · [CPU KV 改动和测试](https://api.github.com/repos/vllm-project/vllm/pulls/69348/files?per_page=100)

![vLLM 作者在双 B300、PP2、Qwen3-0.6B 上复测 10/18 层、8 GB 的默认 CPU 池。原版调度器和两个阶段分别算出 1,525、1,525、847 个块，修复后均为 847 个。该池不足以容纳所需 1,131 块，CPU 前缀命中轮实为零命中。](assets/pp-cpu-kv-chunks.png)

作者使用 2 张 B300、Qwen3-0.6B、PP2，试了 10/18 和 18/10 层，单个提示顺序发送、各生成 32 token。上图为默认 CPU 池的 8 GB、10/18 层一行，旧版在回载路径退出，修订版完成顺序回放。该 CPU 池只能容纳所需 1,131 块中的 847 块，LRU 提前淘汰，CPU 前缀命中轮实为零命中。另有 16 GB tiering 的 10/18 和 18/10 两种分段，旧版启动超时，修订版均实现完整 CPU 前缀命中，各有 16/16 条输出与 HBM 命中结果一致。实验分支是 `0907d2dd00`，合入 head 是 `bec7955ec202`。[两套池的原始实验表](https://github.com/vllm-project/vllm/pull/69348)

## 专家权重分层的已核背景

LMSYS Paged Experts 正文标 12 月 2 日日粒度，未核到可归窗时刻。作者在 RTX 5070 Ti 16 GB、PCIe 5.0、62 GB RAM 的桌面机上测预热后单请求解码，RAM 层各行保留 10,240-token KV。Qwen3-Next-80B-A3B NVFP4 的 116 tok/s 来自将专家放在主机 RAM 的配置，DeepSeek-V4-Flash 的 13.0 tok/s 来自再加入 NVMe 的配置。两数对应不同权重和存储层。作者未测 CPU offload。11 月 21 日已合入的 SGLang #51279 只对应专家预复制，另一个 NVMe PR 仅由文章定位到，未核对应补丁。[作者技术正文](https://www.lmsys.org/blog/2026-12-02-paged-experts/) · [预复制原 PR](https://api.github.com/repos/sgl-project/sglang/pulls/51279) · [预复制补丁](https://api.github.com/repos/sgl-project/sglang/pulls/51279/files?per_page=100)

多服务同机配置应分别核算独立权重、固定主机页、GPU 与 CPU KV、工作区、CUDA Graph 和并发回载余量。本期两项合入分别有启动分配和布局回归证据，仍缺多模型隔离、抢占及生产尾延迟测量。

显存、调度、计算和数据路径各读两页，共 160 行、137 个仓库，其中 18 行的返回推送时间在主窗外。四类第二页均有续页，仓库推送时间用于发现线索。[显存](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-01T22%3A20%3A00Z..2026-12-02T22%3A20%3A00Z&sort=updated) · [调度](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-01T22%3A20%3A00Z..2026-12-02T22%3A20%3A00Z&sort=updated) · [计算](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-01T22%3A20%3A00Z..2026-12-02T22%3A20%3A00Z&sort=updated) · [数据路径](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-01T22%3A20%3A00Z..2026-12-02T22%3A20%3A00Z&sort=updated)
