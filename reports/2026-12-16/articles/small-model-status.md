# 小模型｜Nemotron 3.5 Decision 8B 一次读取能回答多道判断题

NVIDIA 于 12 月 15 日 16:00 UTC 发文介绍 Nemotron 3.5 Decision 8B。给定同一段状态和多个选项式问题，快速模式只读一次，在同一次前向中给出各题选项的概率。准确模式逐题读取，让每个问题分别影响对状态的理解。[NVIDIA 技术文章](https://developer.nvidia.com/blog/nvidia-nemotron-3-5-decision-brings-fast-accurate-decisions-to-ai-agents/)

作者在 Decision Index 上用单张 RTX PRO 6000，报告每次决策延迟中位数约 18 毫秒。这个数字没有给出目标业务的排队开销。评估时可固定状态长度，逐步增加问题数，同时比较每题准确率、整批用时和显存峰值。若某道题会改变后续状态，应先更新输入再做下一轮判断。

## 两种部署规格

模型卡列出采用双向注意力的稠密 Ministral 3 架构，量化前参数量为 8.49B，许可为 OpenMDW 1.1。下表只计算权重，另需预留激活和运行时空间。

| 格式 | 模型卡列出的硬件范围 | 权重占用 |
| --- | --- | ---: |
| BF16 | Ampere 及更新架构 | 约 17 GB |
| NVFP4 | Blackwell 原生 FP4 执行 | 约 7.09 GB |

[BF16 模型卡](https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Decision-8B-BF16/raw/23d5cfcfa6df559b92b1d4be81c7d980055f829e/README.md) · [NVFP4 模型卡](https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Decision-8B-NVFP4/raw/ef1a265d1bb1cf78685ef48cf249a9e3e0b28535/README.md)。BF16 仓库创建于 11 月 6 日，NVFP4 仓库创建于 11 月 12 日，两个仓库最近修改均为 12 月 15 日 13:10 UTC。仓库时间和技术文章发布时间分别记录，未验证在线 API 开通时间。[BF16 元数据](https://huggingface.co/api/models/nvidia/NVIDIA-Nemotron-3.5-Decision-8B-BF16) · [NVFP4 元数据](https://huggingface.co/api/models/nvidia/NVIDIA-Nemotron-3.5-Decision-8B-NVFP4)

## 多实例部署要验证什么

先测单实例峰值，再并发启动两个实例，检查配额、排队与回收。不同模型及不同量化格式不共享权重。同版实例也要先核许可、分片布局、只读映射和进程生命周期，再验证一方退出后另一方的输出。双向注意力使前文表示可能随后文变化，不能直接套用生成式前缀缓存。可固定前文、变更问题，逐题比对复用与完整计算的概率。
