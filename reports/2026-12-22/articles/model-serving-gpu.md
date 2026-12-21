# 固定解码角色后，视觉塔占用的显存可以省下来

## 哪些节点可以不加载视觉塔

预填充与解码分离时，固定的解码节点直接接收已经算好的 KV，无需再对图像做编码。SGLang #59333 仅在已适配模型的纯解码路径跳过视觉塔加载，省去相应的多模态嵌入缓存。encoder_only 仍加载视觉塔。部署时要同时核实节点是 decode 角色，且没有开启 --enable-pd-role-switch。需要临时接管预填充的节点仍要保留编码能力。[PR #59333](https://github.com/sgl-project/sglang/pull/59333) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/59333/files?per_page=100)

作者用 B300、Qwen3-VL-8B-Instruct、TP1，静态内存比例 0.85，开启 CUDA Graph。在未启用 CUDA IPC 的纯解码端对照中，权重占用从 16.52 降到 15.42 GB，解码端 KV 容量从 1,530,560 增到 1,539,584 个词元，多出 9,024 个。启用角色切换后，容量仍在基线水平。另开 CUDA IPC 特征传输时，解码端仍为传输预留 1,024 MiB，不能把权重减少量全部计入 KV。

## 跨节点拷贝如何处理取消

vLLM #72819 为 CPU 卸载引入基于 NIXL 的跨节点搬运组件。每个可寻址区域预建描述符列表，提交时选取编号，按本地和远端区域分组、拆分传输。复用描述符省掉了逐次重建的步骤。[PR #72819](https://github.com/vllm-project/vllm/pull/72819) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/72819/files?per_page=100)

中止请求后仍须等在途传输排空才能释放缓冲区。遇到超时或完成状态未知，应保留相关缓冲区，避免新请求复用一块仍可能被写入的内存。此次合入只覆盖搬运组件，完整远端卸载的可用性和端到端收益仍需验证。

## 从单模型容量到多模型预算

同卡部署多个模型时，先逐个扣除独立常驻权重，再为计算图、工作区、传输缓冲和峰值留余量。逐级提高超配比，记录抢占、重算、主机及网络带宽和尾延迟。[双 Spark 的容量与吞吐对照](/ai-infra-reports/2026-12-22/hardware-status/)说明可容纳的词元变多，生成速度仍可能下降。

显存、调度、计算和数据路径各读两页，共 160 行、152 个仓库，23 行推送时间在主窗外。四类都还有未读的第三页。推送仅作发现线索。

[显存1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-20T22%3A20%3A00Z..2026-12-21T22%3A20%3A00Z&sort=updated) · [显存2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-20T22%3A20%3A00Z..2026-12-21T22%3A20%3A00Z&sort=updated) · [调度1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-20T22%3A20%3A00Z..2026-12-21T22%3A20%3A00Z&sort=updated) · [调度2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-20T22%3A20%3A00Z..2026-12-21T22%3A20%3A00Z&sort=updated) · [计算1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-20T22%3A20%3A00Z..2026-12-21T22%3A20%3A00Z&sort=updated) · [计算2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-20T22%3A20%3A00Z..2026-12-21T22%3A20%3A00Z&sort=updated) · [数据路径1](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-20T22%3A20%3A00Z..2026-12-21T22%3A20%3A00Z&sort=updated) · [数据路径2](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-20T22%3A20%3A00Z..2026-12-21T22%3A20%3A00Z&sort=updated)
