# 跨端传 KV，先核对地址和等待点

## vLLM

Mooncake 注册缓存时，多个张量视图可能共享同一底层分配。#75166 改由 KVCacheMemory 提供页位置和注册区间，减少从视图反推地址的偏差。上线前可比对各视图起止位置、页填充和主机锁页范围。[PR #75166](https://github.com/vllm-project/vllm/pull/75166) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75166/files?per_page=100)

作者在同一节点用两张 B300 分跑预填充和解码，经 Mooncake RDMA 传输。Qwen3-0.6B 的可扩展缓存逐层模式与 main 请求模式对照，35 条提示贪心生成逐词元一致。该测试无法说明跨机速度。另见[NIXL 双向限制与混合缓存逐出](/ai-infra-reports/2026-12-20/model-serving-gpu/)。

## SGLang

#54891 在预填充端异步准备草稿输入，要求 EAGLE 系列、PP=1、可锁页、非 NPU 且不使用 INTRA_NODE_NVLINK 自定义池。排查调度线程等待时，要追踪草稿张量、状态索引和主机缓冲何时可复用。[PR #54891](https://github.com/sgl-project/sglang/pull/54891) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/54891/files?per_page=100)

作者用 GLM-5.3-Flash、NEXTN、8 张 H200 和 Mooncake RDMA，1P1D 两侧各 TP4。约 2,761 词元输入、并发 8，四段 ABBA 剔除冷编译 A1，以 A2 对照 B1/B2，吞吐从 7.52 到 7.66 请求/秒，首字中位数从 733.0 到 701.6 ms。端到端差值不能全部归为调度线程等待。PR 标注 306B，[官方卡片](https://huggingface.co/zai-org/GLM-5.3-Flash/raw/46a050bec13002ad29ee795c16e61cf4fa3c4a9c/README.md)列 320B，无法认定为同一权重快照。另见[Rubin 专家精度与吞吐](/ai-infra-reports/2026-12-20/hardware-status/)。

## DeepInfer

[关闭请求首页](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [技术文章索引](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)中，关闭请求首页已越过主窗下界，未见窗内合入。独立发行、默认分支提交及索引正文尚未查全。

## 发行与提交分开核对

北京时间 12 月 19 日至 20 日每日 06:20 之间，按 main 合入计事件。vLLM 查关闭请求一页，SGLang 两页。两家发行首页未见主窗发布，默认分支提交未独立查全。vLLM、SGLang 和 LMSYS 博客及备用入口读取中断，无法判断是否更新。

[vLLM 请求](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [vLLM 发行](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [SGLang 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [SGLang 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [SGLang 发行](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20)
