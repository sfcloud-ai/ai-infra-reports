# 模型服务与 GPU 超配｜HiSparse 接入 Qwen4，先量出缓存全驻卡的代价

12 月 15 日（UTC），vLLM 合入 #74707。Qwen4 的 QSA 主缓存可保留 NVFP4，索引使用 FP8。Triton split-K 内核按实际行距读取带填充的页。作者在 H200、B200 上分别以 TP1 启动 Qwen4-35B-A3B，按需启用 HiSparse。[PR #74707](https://github.com/vllm-project/vllm/pull/74707) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74707/files?per_page=100)

## 先测驻卡，再测回迁

![单张 B200、Qwen4-35B-A3B、TP1、NVFP4 主缓存，随机 8k 输入和 1k 输出，64 条请求并发 64，全部驻卡。关闭和开启 HiSparse 分别为 4,080 和 3,103 输出 token/s，TPOT 为 12.9 和 15.7 毫秒。](assets/hisparse.png)

在这组 B200 服务对照中，缓存全部留在显存，主机传输量为零。开启后每个输出 token 多用 2.8 毫秒。若想判断扩大并发能否抵消成本，需在同一请求分布下逐步缩小 GPU 池，记录回迁字节、抢占次数、首字和逐词尾延迟。

作者另做了强制卸载的 GSM8K 验证，关闭前缀缓存，H200 和 B200 的 GPU 缓存分别限制到 3G 和 6G。这项实验检验从主机读取时的答题表现。多实例部署还要分别预留每个实例的 KV、索引、工作区和主机池，并验证同时回迁时能否守住显存配额。

## 最后一份循环状态决定能续上多长

同日合入的 #69873 在请求释放前记录 Mamba/GDN 在公共网格边界上最后保留的解码状态，下一轮再存到 CPU。此前按抢占触发写回解决的是写入时机，这次处理的是请求正常结束后能保存到哪个位置。[PR #69873](https://github.com/vllm-project/vllm/pull/69873) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69873/files?per_page=100)

作者用 52 个提示 token、最多生成 45 个 token，结束时实际计算到 96。仅存提示时续请求外部命中 48 个，保留解码状态后命中 96 个。把写入上限设为 80 时仍只命中 48 个。异步停止时若还有后续 token 在途，不能沿用这份 96 token 的状态。作者没有 CUDA 环境，未跑 GDN 的 GPU 用例。上线前要检查源块重用前的同步和驱逐后的恢复结果，命中长度本身不能换算为时延收益。

## 跨仓检索范围

显存、调度、计算和数据路径各读两页，共 160 行、141 个仓库，30 行的推送时间在主窗外。四组第三页均未读。推送时间仅供筛选，数据路径见[硬件页](/ai-infra-reports/2026-12-16/hardware-status/)。

[显存一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-14T22%3A20%3A00Z..2026-12-15T22%3A20%3A00Z&sort=updated) · [显存二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-14T22%3A20%3A00Z..2026-12-15T22%3A20%3A00Z&sort=updated) · [调度一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-14T22%3A20%3A00Z..2026-12-15T22%3A20%3A00Z&sort=updated) · [调度二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-14T22%3A20%3A00Z..2026-12-15T22%3A20%3A00Z&sort=updated) · [计算一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-14T22%3A20%3A00Z..2026-12-15T22%3A20%3A00Z&sort=updated) · [计算二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-14T22%3A20%3A00Z..2026-12-15T22%3A20%3A00Z&sort=updated)
