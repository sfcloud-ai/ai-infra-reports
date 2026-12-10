# GPU 服务｜KV 前缀回载与权重文件页缓存

## 同一模型的两种 KV 回载配置

vLLM #72834 把原生 OffloadingConnector 的两种用法写入 Qwen3.6 部署配方。作者使用 Qwen3.6-35B-A3B-FP8、单 H100 TP1、vLLM 0.34.0，测试为纯文本 eager。CPU 配置给 LRU 64 GiB。作者用约 240 万个不同 token 施压后，复测前缀命中 5,440 token，CPU 向 GPU 回载约 176 MB，耗时约 3 ms。

文件系统配置另设 8 GiB CPU 暂存和持久化文件系统。服务重启后 GPU 和 CPU 均从冷态开始，作者记录三次完整前缀回载，零温输出与冷路径相同。两个配置的容量与回载条件各自独立。约 3 ms 对应 CPU 回载；文件系统测试验证重启后可回载与输出一致。[vLLM PR #72834](https://github.com/vllm-project/vllm/pull/72834) · [同 head 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/72834/files?per_page=100)

## checkpoint 读取结束后可释放 OS 页缓存

vLLM #58625 增加默认关闭的选项。各 rank 加载模型及 drafter 后做同步，对实际读过的权重文件调用 POSIX_FADV_DONTNEED，磁盘权重重载也覆盖。作者在 Linux aarch64 CPU 容器中用 PR 测试快照 a8180ac1fd 与主线 b338d2085f 对照，读两份合计 512 MiB 的 safetensors，启用时 OS 页缓存读后 424 MiB 降到 0，关闭时保持 512 MiB。同一测试快照的相关测试 117 项通过、11 项跳过，另有两项缺加速器且主线同样失败。此处数字限作者的测试快照。这个选项作用于主机的 checkpoint 文件页，GPU 权重和在线 KV 各有独立的生命周期。[vLLM PR #58625](https://github.com/vllm-project/vllm/pull/58625) · [同 head 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/58625/files?per_page=100)

#67504 提供 gpt-oss-120b TP2 合成多轮压测线索，作者提示溢出场景的分层命中归因可能偏移。跨仓显存和调度发现各看两页，末页仍有下一页。[复现材料](https://api.github.com/repos/vllm-project/vllm/pulls/67504/files?per_page=100) · [显存搜索首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-08T22%3A20%3A00Z..2026-12-09T22%3A20%3A00Z&sort=updated) · [显存第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+%22KV+cache%22+offload+GPU+in%3Areadme+pushed%3A2026-12-08T22%3A20%3A00Z..2026-12-09T22%3A20%3A00Z&sort=updated) · [调度搜索首页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-08T22%3A20%3A00Z..2026-12-09T22%3A20%3A00Z&sort=updated) · [调度第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+%22multi-tenant%22+scheduling+isolation+in%3Areadme+pushed%3A2026-12-08T22%3A20%3A00Z..2026-12-09T22%3A20%3A00Z&sort=updated)
