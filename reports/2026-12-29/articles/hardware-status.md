# 硬件与算力平台：MI300X 首词变快，整轮请求省了多少？

八张 MI300X 跑 DeepSeek-V4.1-Flash，单并发首词 P90 从 1.063 秒降到 0.276 秒。要判断能否缩短整轮任务，还得看两次测试各自完成了哪些请求。

## 把 128 行拆成四批

12 月 28 日合入的 [vLLM #75800](https://api.github.com/repos/vllm-project/vllm/pulls/75800)（7016332e）在特定预设下，把提示末尾的滑窗回放拆成四批，每批 32 行，交给已有解码内核。同时把若干首次编译转移到预热。复测应拆开看主机密集发射小内核的时间和首次编译引起的停顿，单看首词无法分配两者的贡献。

## 多出的 50 个并行子任务改变了样本

InferenceX AgentX 测试使用 harness 1.0.15、TP8、mi300x_agentx 纯语言路径、DSpark 固定验证和 FULL_DECODE_ONLY，关闭 breakable graph。主线 22b45754a 与基于该主线的补丁各测一小时。

- 全部样本分别为 343 和 393 个请求。端到端 P90 从 8.023 秒降至 6.981 秒，交互速率 P90 却下降 10.3%。
- 匹配共同请求后，交互速率 P90 从每用户每秒 651.5 个 token 降至 645.2 个，约降 1%。变化的 95% 区间为 −3.3% 至 +7.7%，方向仍不确定。
- 匹配请求并进一步排除主线一次 13 秒停顿涉及的三个请求，端到端 P90 从 7.471 秒降至 7.381 秒，降幅仅 1.2%。

两次回放并非逐位一致。评估上线价值时应同时保留含停顿和排除停顿的结果，单列冷启动、预热、CPU 发射和逐卡同步时间，避免把一次性开销转移误算成稳定收益。

## 换平台要重新测

[H100](https://www.nvidia.com/en-us/data-center/h100/)、[H200](https://www.nvidia.com/en-us/data-center/h200/) 的规格不足以推算相同收益。Pro5500（型号待核实）也缺少可比实测。按实际拓扑分别测卡间通信、跨机 RDMA 和本地存储路径，不能用 HBM 带宽换算这三项。

[实现差异](https://api.github.com/repos/vllm-project/vllm/pulls/75800/files?per_page=100) · [主线记录](https://api.github.com/repos/vllm-project/vllm/commits?per_page=100)
