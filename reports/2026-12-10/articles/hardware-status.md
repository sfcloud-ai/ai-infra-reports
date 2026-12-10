# 推理硬件｜NCCL 扩大节点诊断范围

NVIDIA 的排障文章把通讯问题定位分成两个阶段。NCCL 2.31 已有诊断框架，也是文章 walkthrough 的版本。NCCL 2.32 扩大两条路径的检查范围。[NVIDIA 技术正文](https://developer.nvidia.com/blog/solve-nccl-communication-issues-faster-with-runtime-diagnostics/) · [NVIDIA 技术目录](https://developer.nvidia.com/blog/)

| 路径 | 何时执行 | 2.32 新增示例 |
| --- | --- | --- |
| 主动诊断 | 启用后在 communicator 初始化同步执行 | 用 `ib_write_bw` 做同 NIC、跨 NIC 带宽探测 |
| RAS | 异步收集并比较各 rank 的清单与配置 | 增加 PCIe ACS、ATS、IOMMU 信息以及 GPU Xid、NVSwitch SXid 的主机归属线索 |

![NCCL 2.32 诊断范围。初始化的主动带宽探测需显式开启，测试同 NIC 和跨 NIC。异步 RAS 比较各 rank 的清单和配置，补充 PCIe 与 GPU/NVSwitch 错误定位。](assets/nccl-diagnostics.png)

文章展示如何缩小排障范围。落到不同集群时需核对 NCCL 版本和实际网卡、PCIe、NVLink 拓扑。图中是检查路径，未给训练或推理吞吐收益。计算和数据路径发现各看两页，末页均仍有下一页。[计算发现首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-08T22%3A20%3A00Z..2026-12-09T22%3A20%3A00Z&sort=updated) · [计算第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-08T22%3A20%3A00Z..2026-12-09T22%3A20%3A00Z&sort=updated) · [数据路径首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-08T22%3A20%3A00Z..2026-12-09T22%3A20%3A00Z&sort=updated) · [数据路径第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-08T22%3A20%3A00Z..2026-12-09T22%3A20%3A00Z&sort=updated)
