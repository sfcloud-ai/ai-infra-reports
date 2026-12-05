# 硬件与算力平台｜单 H200 的 Gemma 4 吞吐对照

## 同并发比吞吐

NVIDIA 于北京时间 01:49 发布 NIM 2.1.6 调优说明。厂商用 Dynamo AIPerf 跑流式负载，筛除请求错误率超过 1% 的测试点，并以平均 ITL ≤20 ms、平均 TTFT ≤10 s 选择并发，再在同并发测基线。这个口径适合比较指定时延约束下的调优效果。[厂商正文、筛选规则及对照](https://developer.nvidia.com/blog/how-nvidia-nim-tuning-delivers-2x-throughput-for-open-models/)

| 案例 | 测试条件 | 厂商结果 |
| --- | --- | --- |
| Gemma 4 26B A4B IT | 单 H200、BF16、TP1、并发 8 | 基础 vLLM 配方 258 输出 token/s/GPU，NIM 调优约为其两倍。调优点 ITL 14.5 ms，TTFT 1.2 s。 |

厂商同时描述约 8K 输入/1K 输出的多轮聊天档和约 64K 输入/400 输出的 agentic 档。复现时应固定模型检查点、精度、并行度、流量轨迹以及输出吞吐定义，再同时看失败比例与平均及尾部时延。此处的单卡同并发数据无法给出其他模型、加速卡或多租户环境的 p99。NVIDIA 另有计算单元利用率文章，可用于补充观测指标，吞吐数字仍来自上述 NIM 对照。[Gemma 点与 AIPerf 工作负载](https://developer.nvidia.com/blog/how-nvidia-nim-tuning-delivers-2x-throughput-for-open-models/) · [计算效率测量说明](https://developer.nvidia.com/blog/measure-gpu-compute-efficiency-at-scale-with-nvidia-tensor-flop-utilization/)
