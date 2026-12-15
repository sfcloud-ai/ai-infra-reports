# 模型服务与 GPU 超配｜按抢占写回 KV，何时能省掉主机传输？

vLLM 12 月 14 日（UTC）合入 #74021。CPU 卸载默认仍在计算时保存 KV（`on_compute`）。显式选择 `store_trigger="on_preemption"` 后，抢占才触发保存，其他请求也能复用已卸载的匹配前缀。对很少抢占的服务，先看有多少写回从未被读过。[PR #74021](https://github.com/vllm-project/vllm/pull/74021) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74021/files?per_page=100)

## 写回减少，回载可能增加

作者在 A100 40GB 上用 Qwen2.5-14B-Instruct BF16 做三轮拉丁方对照。GPU 池为 520 块、每块 64 token，CPU 池为 12 GiB。这组历史基准使用提交 290316fb16，当时两组都设了 `offload_prompt_only=False`。合入版选择 `on_preemption` 后会在内部把该值设为 False，同时保留已提交的提示和解码 KV。显式传入 `offload_prompt_only` 会触发 `ValueError`。

![作者在 A100 40GB 上用 Qwen2.5-14B-Instruct BF16 对比计算时保存与抢占时保存。无抢占时 D2H 从 3,264 降至 0 MiB，高抢占时从 7,992 降至 1,980 MiB，H2D 从 1,248 增至 1,968 MiB。测试提交 290316fb16。](assets/kv-transfer.png)

无抢占组分两波，每波 8 个请求，输入 1,024、输出 128 token。输出吞吐从 250.3 到 252.2 token/s。高抢占组有 18 个请求，每个输入 1,792、输出 640 token，依次错开 15 毫秒。抢占次数从 4 次增至 6 次，输出吞吐从 307.2 到 305.1 token/s。上线试验应同时记录双向传输、重算量和首字延迟，单看写回量会漏掉回载成本。

## HiSparse 的 64 GiB 怎么分

12 月 13 日（UTC）合入的 #68771 用 `hisparse_config.auto_total_host_mem_gib` 指定每副本主机总预算。启用前缀缓存时，主机页与索引缓存都要命中。自动配置按两边能容纳相同 token 数分配，GLM-5.3 示例约为 60.2 和 3.8 GiB。[PR #68771](https://github.com/vllm-project/vllm/pull/68771) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/68771/files?per_page=100)

作者在 4 张 B200 上用 GLM-5.3-NVFP4、TP4、FP8 KV，将 GPU 缓存限制到 3,000 块。重访 4,000 token 提示时，中间插入 3、10 或 40 条其他提示，旧主线只配主机池均命中 0，新配置均命中 3,968 token。旧基线取自更早运行，两组都用匿名 mmap 替代 memfd。实测是四个 rank 共享索引区，分 rank 副本只做了单元测试。

## 跨仓检索范围

显存、调度、计算和数据路径各取两页，160 行对应 147 个仓库，28 行推送时间在窗外。四组都还有第三页。推送时间只用来筛线索，合入另查原记录。

[显存一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-13T22%3A20%3A00Z..2026-12-14T22%3A20%3A00Z&sort=updated) · [显存二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-13T22%3A20%3A00Z..2026-12-14T22%3A20%3A00Z&sort=updated) · [调度一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-13T22%3A20%3A00Z..2026-12-14T22%3A20%3A00Z&sort=updated) · [调度二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-13T22%3A20%3A00Z..2026-12-14T22%3A20%3A00Z&sort=updated) · [计算一](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-13T22%3A20%3A00Z..2026-12-14T22%3A20%3A00Z&sort=updated) · [计算二](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-13T22%3A20%3A00Z..2026-12-14T22%3A20%3A00Z&sort=updated)。数据路径见[硬件页](/ai-infra-reports/2026-12-15/hardware-status/)。
