# 小模型｜Qwen4 单请求优化进入 SGLang 主线

此前 #58047 进入 qwen4 专用分支。SGLang 这次按合入顺序把 12 项改动移植到 main，并适配主线接口。这些内核要求 SM120、Qwen 架构和非确定性模式，单请求行数不得超过草稿词元数。用户是否能复现单请求增益，首先取决于选用哪条 MoE 路径。SM12x 上主线自动选择 FlashInfer CUTLASS，作者为目标模型和投机路径都指定了 Marlin。[PR #58344](https://github.com/sgl-project/sglang/pull/58344) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/58344/files?per_page=100)

## 同一组长提示，分两种投机策略看

每个服务使用一张 RTX PRO 6000 Blackwell Server Edition 96 GB，加载 RadixArk 的 Qwen4-35B-A3B-NVFP4。作者比较 eceace84ca 与本 PR，每组在两张卡上分别启动单卡服务，取两次运行的平均输出速度。LongBench-v2 共 8 条 120K 提示，每次生成 2,048 个词元，批量为 1，贪心解码并忽略提前结束标记。

| 策略 | 主线基线 token/s | 移植后 token/s | 流式分块间隔中位数 |
| --- | ---: | ---: | ---: |
| MTP | 140.6 | 186.8 | 10.31 → 7.25 ms |
| DFlash2 | 188.8 | 193.2 | 10.72 → 9.11 ms |

在这 8 条提示中，DFlash2 每步平均接受量从 3.71 降至 3.28 个词元，抵消了缩短步间隔的大部分收益。比较两种策略时应同时记录接受量、间隔和长提示显存峰值。这组结果只覆盖单请求，不能用来预测并发容量。

## 激活规模和驻留预算

[Qwen 官方模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [FP8 卡片](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8/raw/96ea0a8503cae69ab63ba4710bce595e50d2998e/README.md)列出 35B、每步激活 3B，另列 20B n-gram 嵌入和 2B MTP。设备预算不能只按激活参数计算。此次变化是引擎代码移植，第三方量化测试也不能作为官方新权重发布的证据。
