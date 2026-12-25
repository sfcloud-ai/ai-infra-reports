# 八张 MI300X 分摊索引计算，首词元更快，整次请求呢？

在 GLM-5.3 预填充时，如果八个注意力并行分片各自给所有行打分，同一批索引分数就会重复计算八遍。SGLang #59699 将按行拆分的路径扩展到 gfx942 的 aiter 实现。各分片只算自己负责的行，再汇集选出的 top-k 索引。[PR #59699](https://github.com/sgl-project/sglang/pull/59699) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/59699/files?per_page=100)

## 首词元与完整请求分开看

以下是作者在 12 月 24 日 UTC 用单机八张 MI300X、TP8 跑出的 InferenceX AgentX 榜单模拟数据，使用 GLM-5.3 FP8 MTP 配方。这套配方原为 MI355X 设计，作者在 MI300X 上用相同命令比较两组。对照 12 月 19 日的原镜像与替换为提交 2a9ba720f7 运行文件的版本，每组每档并发各跑一小时。测试关闭工具和推理解析器，使用 real-draft-token 模式模拟平均每步接受 2.94 个词元，与按模型实际输出判断接受长度的实验分开。实际业务中的接受长度会随输入变化。

下表按各组整小时内的全部请求统计。并发 1 的对照组在服务就绪后仍编译了一个内核文件。

| 并发 | 首词元 P90（秒） | 端到端 P90（秒） |
| --- | --- | --- |
| 1 | 4.766 → 1.685 | 35.016 → 34.731 |
| 2 | 3.346 → 1.356 | 31.510 → 31.996 |

![作者在单机八张 MI300X、TP8、GLM-5.3 FP8 MTP、模拟平均接受长度 2.94、并发 2 时，统计各组整小时全部请求，端到端 P90 从 31.510 升至 31.996 秒。仅统计共同的 333 条请求则降至 28.647 秒，区间跨零。](assets/mi300x.png)

并发 2 时，改动组在一小时内多回放了 12 条请求。按各组整小时全部请求统计，端到端 P90 上升 1.5%。只比较两组共同回放的 333 条请求，端到端 P90 从 31.510 降至 28.647 秒，下降 9.1%，但 95% 区间为 −17.5% 至 +1.8%，跨过零。样本选择改变了变化方向，现有数据无法判定端到端性能退化或改善。两个分位数可能来自不同请求，不能相减来估算解码耗时。复测时可按提示长度分组，逐请求记录预填充、集合通信和解码时间。

## SM12x 还要检查容器里的编译器

vLLM #69260 在 SM12x 上检测到 nvcc 低于 13.0 时禁用相应 DeepGEMM 路径，改走回退实现。作者在 WSL2、RTX 5060 Ti 上使用 PyTorch 2.14+cu132，实际 Toolkit 却是 12.9。作者在 8059afe7d8 上加载分块 FP8 的 Qwen3-0.6B-FP8，回退到 CutlassFp8BlockScaledMMKernel，与主线显式关闭 DeepGEMM 时的样例输出逐字节一致。排障时应在运行容器内核对 nvcc 的路径和版本，再检查启动日志选了哪个后端。此次兼容修复未给出跨卡性能结论。[PR #69260](https://github.com/vllm-project/vllm/pull/69260) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69260/files?per_page=100)

数据通路检索见[第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-24T22%3A20%3A00Z..2026-12-25T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-24T22%3A20%3A00Z..2026-12-25T22%3A20%3A00Z&sort=updated)，第二页仍有后续结果。
