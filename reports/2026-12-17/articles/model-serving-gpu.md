# GPU 服务｜GLM-5.3-Flash 把稀疏 KV 放入主存，循环状态留在 GPU

同样的 GPU 缓存预算能登记更多 token，关键在于哪些状态可以按需读回。SGLang 将 HiSparse 接入分离部署的预填充和解码实例。原生 NIXL 把 DSA 的键值直接送到解码侧锁页主存，GPU 缓冲区只接收选中的部分。KDA 每步更新的循环状态仍驻留 GPU。[PR #43533](https://github.com/sgl-project/sglang/pull/43533) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/43533/files?per_page=100)

![作者在 8 张 H200 上运行 GLM-5.3-Flash，解码每 rank 的 GPU KV 预算固定为 25.19 GB。仅在解码侧切换 HiSparse，关闭时逻辑容量为 4,512,000 token，开启并将主机与设备比设为 2 后为 8,508,416 token。](assets/glm-kv.png)

作者用一个预填充实例和一个解码实例，各 TP4/EP4，关闭投机解码。两端的预填充和解码后端都设为 TileLang，使用 FP8 KV，只有解码实例开启 HiSparse。图中约 89% 的增幅只计逻辑 KV 容量。要估算并发上限，还需在长短请求混跑时记录主存峰值、回迁带宽和 P99 延迟。[GLM 官方模型卡](https://huggingface.co/zai-org/GLM-5.3-Flash/raw/46a050bec13002ad29ee795c16e61cf4fa3c4a9c/README.md)列出总参数 320B、激活 18B。部署预算仍要计入完整权重、索引、循环状态、通信和计算图。

## 回退后，草稿和目标模型要恢复到同一个位置

EAGLE 或 MTP 的独立池与目标模型共用词元槽位编号。请求退回队列后，另一条请求可能改写这个槽位。SGLang 为分离部署解码端的 cpu_tensor 备份补上独立草稿池，丢弃请求时释放快照，恢复失败则留下备份供清理。[PR #44899](https://github.com/sgl-project/sglang/pull/44899) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/44899/files?per_page=100)

作者报告 10 项 CPU 测试通过，其中设备同步由模拟实现。早期复现用了假权重。MI350X 上使用 GLM-5.3 MXFP4 真权重、两侧各 TP4/EP4，作者把改动兼容移植到固定镜像和 PD 验证覆盖层上。四个解码 rank 的草稿 KV 与索引器、缩放信息在恢复前后逐字节一致。早期尝试分别碰到快照时效断言过严和客户端 JSON 序列化错误。后者发生在恢复通过之后，随后单独重跑了中止和新请求，两项均通过。观察工具会增加同步，无法据此估算线上吞吐。

## Mamba 块的位置取决于张量步幅

vLLM 注册卸载缓存时按张量实际步幅定位 Mamba 块。如果相邻块之间有填充，直接乘页长会读到前一块留下的间隙。验证时应分别用有填充和无填充的布局逐块比对回迁结果。作者的端到端运行使用 vllm/vllm-openai:qwen4 镜像和附加改动，主线单独运行的结果仍待验证。[PR #74055](https://github.com/vllm-project/vllm/pull/74055) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74055/files?per_page=100)

## 跨仓检索范围

显存、调度、计算和数据路径各读两页，共 160 行、150 个仓库，28 行推送时间在主窗之外。四组均有第三页未读，排名和推送时间只作线索。[显存1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-15T22%3A20%3A00Z..2026-12-16T22%3A20%3A00Z&sort=updated) · [显存2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-15T22%3A20%3A00Z..2026-12-16T22%3A20%3A00Z&sort=updated) · [调度1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-15T22%3A20%3A00Z..2026-12-16T22%3A20%3A00Z&sort=updated) · [调度2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-15T22%3A20%3A00Z..2026-12-16T22%3A20%3A00Z&sort=updated) · [计算1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-15T22%3A20%3A00Z..2026-12-16T22%3A20%3A00Z&sort=updated) · [计算2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-15T22%3A20%3A00Z..2026-12-16T22%3A20%3A00Z&sort=updated) · [数据路径1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-15T22%3A20%3A00Z..2026-12-16T22%3A20%3A00Z&sort=updated) · [数据路径2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-15T22%3A20%3A00Z..2026-12-16T22%3A20%3A00Z&sort=updated)
