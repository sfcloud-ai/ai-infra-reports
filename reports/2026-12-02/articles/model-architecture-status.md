# 模型与架构：Amazon Ergo 的总权重、激活参数与首日适配

## 同一模型的两种参数口径

Amazon 于北京时间 12 月 2 日 01:45 公告 Ergo。公告和官方模型卡给出 1.1T 总参数、55B 激活参数，开放权重按专门许可提供。Hugging Face 仓在 11 月 23 日创建，主窗内更新过。本次新闻以 12 月 2 日的 Amazon 公告时间归窗。[Amazon 公告](https://www.aboutamazon.com/amazon-ergo) · [官方模型卡](https://huggingface.co/Amazon-FMR/Ergo)

MoE 中每个 token 的激活参数描述条件计算规模。部署前仍需按实际 checkpoint、权重精度和分片安排核算总权重驻留，再另计 KV、专家计算工作区、通信与图缓冲。若要评估多实例共用权重，应固定使用的 checkpoint、量化布局及 TP/EP，再测生命周期和租户隔离。

## 两条首日适配和一组厂商服务数据

vLLM 的首日文档涉及 DeepGEMM MegaMoE、选择性 FP8 KV 和 DSpark。SGLang 文档按 Rubin、GB300、B300、B200 及各权重精度说明部署路径。Amazon 报告 Trainium3 上 Bedrock 服务超过 400 输出 tok/s，属于该厂商服务条件。这里没有统一请求长度、并发及硬件条件的横向对照。[vLLM 首日文档](https://vllm.ai/blog/2026-12-01-amazon-ergo) · [SGLang 首日文档](https://www.sglang.io/blog/amazon-ergo-day0-support) · [Amazon 服务说明](https://www.aboutamazon.com/amazon-ergo)

## 其他厂商的已查入口

GLM、DeepSeek、Qwen 各有本期读取的权重目录和固定模型卡。三家的官方文章读取仍有缺口。DeepSeek GitHub 组织活动只读两页，返回记录均晚于截稿，且仍有下一页，无法替代官网文章。[GLM 权重目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [DeepSeek 权重目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [Qwen 权重目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [DeepSeek 组织活动第二页](https://api.github.com/organizations/148330874/events?page=2&per_page=100)
