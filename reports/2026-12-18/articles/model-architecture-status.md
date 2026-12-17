# 模型架构｜Inkling 2 Small 缩减卷积状态预留

## 卷积层还会读多远

Inkling 2 Small 的卷积历史只有一部分会被后续计算读取。vLLM 改为按后续仍需读取的范围保留卷积缓存。在途词元为 16,384 时，合入实现每个卷积组从预留 4,098 块降到 9 块。其他注意力缓存仍需另计。[PR #69444](https://github.com/vllm-project/vllm/pull/69444) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69444/files?per_page=100)

[模型目录](https://huggingface.co/api/models?direction=-1&expand=sha&expand=createdAt&limit=15&search=Inkling-2-Small&sort=downloads) · [同版模型卡](https://huggingface.co/thinkingmachines/Inkling-2-Small/raw/885d78bfca61a7e9a498e33cfa7ad35850533b8c/README.md) · [文本配置](https://huggingface.co/thinkingmachines/Inkling-2-Small/raw/885d78bfca61a7e9a498e33cfa7ad35850533b8c/config.json)列出总参数 594B、激活 17B，文本配置有 48 层、48 个查询头和 8 个 KV 头。估算能否部署时，要按实际分片与精度计算常驻权重，再扣除通信、计算图和运行工作区。17B 激活量不能代替权重预算。

## 冷态能多跑请求，热态已没有并发余量

![Inkling 2 Small 的 14 块移植版与原版对照。冷态吞吐从 399.8 升至 664.0 token/s，CPU 热态从 1,417.1 降至 1,407.2 token/s。合入版预留 9 块，未使用这组计时。](assets/inkling.png)

作者把改动移植到 nightly 8586ccbcf5，每卷积组预留 14 块，并保留合入版已去掉的共享在途预留。两组均为 H200、TP4、32 条 60K 输入、每条输出 3,000 个词元，CPU 缓存层 128 GiB。以下均为该移植对照。

| 状态 | 峰值运行请求 | 平均首词等待 | 每输出词元耗时 |
| --- | ---: | ---: | ---: |
| 冷态 | 6 → 32 | 103.6 → 43.0 秒 | 12.9 → 33.4 毫秒 |
| CPU 热态 | 32 → 32 | 5.1 → 4.3 秒 | 20.8 → 21.3 毫秒 |

冷态吞吐上升时，单条请求的逐词等待也变长。热态基线已经能同时运行全部 32 条请求。作者另将当前实现移植到 nightly f2f9edcac3，各跑一次，冷态和 CPU 热态分别为 655.7 和 1,412.4 token/s，均无抢占。与保留共享预留的版本比较，36 例贪心输出中 35 例一致。单次运行仍不足以判断并发下的输出稳定性。

## 公告核查

[SGLang 的 Inkling 文章](https://www.sglang.io/blog/inkling-2-small-day0-support)标注 11 月 12 日，仅作背景。[GLM 目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)首屏的最近修改均早于主窗。DeepSeek 新闻、GLM 原站与两个备查入口、Qwen 文章与研究入口中断。[基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme)也无法补齐公告，不能据此排除新发布。
