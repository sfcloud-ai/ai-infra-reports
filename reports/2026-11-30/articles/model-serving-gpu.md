# 模型服务与 GPU 超配：MoRI WRITE 按解码 DCP rank 写入 MLA KV

## 直接写到持有这段 token 的 rank

vLLM #64722 于北京时间 11 月 29 日 22:02 合入。预填充和解码分开部署时，MoRI WRITE 按 block 内的 interleave，把各段 MLA KV 写给实际持有它的解码 DCP rank。循环状态沿用 TP 的 head 分片方式。握手会拒绝不兼容的布局。支持范围包括 ROCm 上的 MoRI WRITE、MLA 以及补丁所列的 block 和 interleave 约束。[原 PR](https://github.com/vllm-project/vllm/pull/64722) · [分片与握手实现](https://api.github.com/repos/vllm-project/vllm/pulls/64722/files?page=1&per_page=100)

## 同一实验里，容量、完成数和单请求时延各是多少

作者在单节点 8 张 MI355X 上测试 DeepSeek-R1，两组预填充均为 TP4，端到端测试均应用 #64330。基线是 main 加 #64330 的 TP4 解码，对照使用该 PR 的 TP4+DCP4，下面列 interleave 1 的结果。数据使用 xGMI 上的 MoRI WRITE、BF16 KV 与 64-token block。作者的随机负载含 640 个请求，每个请求 8K 输入、4K 输出，最高并发 256，发起速率每秒 2 个请求。[实验配置](https://github.com/vllm-project/vllm/pull/64722)

在 interleave 1 的对照中，解码 KV 容量由 1,447,424 增至 5,664,512 token，约为原来的 3.9 倍。该 PR 的 TP4+DCP4 完成 640/640，基线完成 426/640，其余 214 个请求遇到 decode-block 超时。按 8 张卡折算、只计成功请求的每卡输出从 247.9 增至 295.1 token/s，同时每输出 token 耗时中位值从 63.3 升至 93.1 ms。[作者对照表](https://github.com/vllm-project/vllm/pull/64722)

Kimi-Linear-48B-A3B-Instruct 的 1.54 倍 KV 容量来自另一组 TP2/DCP2 对照。对 30–80B 或 200–500B 的同卡模型池，应分别核算各模型总参数、实际 dtype 和分片权重驻留，再计 KV、图缓冲、工作区与抢占回载。这两组数字未测异模型独立权重、同卡租户隔离或服务尾延迟。[Kimi 对照](https://github.com/vllm-project/vllm/pull/64722)

## 跨仓检索边界

内存、调度、计算和数据路径四类查询各读两页，共 160 行、144 个不同仓库。17 行推送时间落在主窗外，各组第二页仍有下一页。列表用于筛线索，本页合入时间与机制另有实际 PR 和补丁。[内存](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-11-28T22%3A20%3A00Z..2026-11-29T22%3A20%3A00Z&sort=updated) · [调度](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-11-28T22%3A20%3A00Z..2026-11-29T22%3A20%3A00Z&sort=updated) · [计算](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-11-28T22%3A20%3A00Z..2026-11-29T22%3A20%3A00Z&sort=updated) · [数据路径](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-11-28T22%3A20%3A00Z..2026-11-29T22%3A20%3A00Z&sort=updated)
