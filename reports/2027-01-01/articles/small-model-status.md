# H100 开启批次不变模式后，Qwen3 的专家内核怎样选分块？

## 固定配置也能按硬件和专家形状调优

Qwen3-30B-A3B 原模型卡列出总参数 30.5B、每次激活 3.3B。激活规模决定了部分计算量，部署仍要为其余专家权重留空间。[原模型卡](https://huggingface.co/Qwen/Qwen3-30B-A3B/raw/main/README.md)

在 Hopper 上开启 VLLM_BATCH_INVARIANT=1 后，分块 FP8 专家走 TritonExperts。此前没有匹配的配置，回退到 64×64×32。vLLM #78510 为这一专家形状改用 64×128×128、4 个线程束和三级流水。不同批次行数仍使用同一配置。[PR #78510](https://github.com/vllm-project/vllm/pull/78510) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/78510/files?per_page=100)

## 两项增幅的分母不同

作者在 H100 80GB PCIe、TP1 上运行 Qwen3-30B-A3B-Thinking-2507-FP8，同一 nightly 安装包只替换配置文件，对照 b2d1dad0 和 45fe999e。并发 32 的随机负载交替启动新服务，主线四次、变更三次取均值。输入 128、输出 512 时，每秒输出从 1,744 增至 2,092 词元。输入 4,096、输出 1 时，计入输入和输出的总吞吐从 28,386 增至 43,264 词元/秒。

![H100 80GB PCIe，TP1、批次不变模式、并发 32。输入 128 输出 512 的输出吞吐提高 20%，输入 4096 输出 1 的总吞吐提高 52%。](assets/hopper.png)

## 还剩哪项测试没过？

作者报告批次不变测试中 31 个非跳过用例通过 30 个，另有 4 个跳过。剩余一项的显存利用比例固定为 0.4，无法容纳该模型。作者本地改到 0.85 后，主线和改动版单独重跑该项均通过。比例调整没有合入，需授权访问的 Gemma 滑窗测试未覆盖。另见[Blackwell 小批量解码](/ai-infra-reports/2027-01-01/hardware-status/)，两种硬件的测试条件不同。
