# 前沿小模型｜核对 ZAYA 发布时间与 Qwen4Exp 缓存改动

## ZAYA 的模型卡和上期工程事件

Zyphra 的 ZAYA1.5-8B-Diffusion 官方公告只有 12 月 10 日的日期。Hugging Face 原始元数据列出 12 月 9 日 13:01:37 UTC 创建、12 月 10 日 21:47:46 UTC 修改，两条均早于本期主窗下界。模型卡列出 8.8B 总参数、1.3B 激活参数（含嵌入层）、剔除嵌入层约 0.75B，以及另计 0.67B 的草稿头。前一期已收录 vLLM 的运行配方，本期仅保留这项状态。[Zyphra 官方公告](https://www.zyphra.com/our-work/zaya1.5-8b-diffusion) · [Hub 元数据](https://huggingface.co/api/models/Zyphra/ZAYA1.5-8B-Diffusion) · [原模型卡](https://huggingface.co/Zyphra/ZAYA1.5-8B-Diffusion/raw/main/README.md) · [vLLM 配套文章](https://vllm.ai/blog/2026-12-10-zaya1.5-8b-diffusion)

## 权重检查与服务测量

本页权重目录检查覆盖 Qwen 官方 Hugging Face 账户首屏 50 条，按返回的修改时间记录浏览范围。ModelScope 搜索接口未在本期 GET 采集中使用。Qwen4Exp 的 Ampere NVFP4 改动属于引擎的 KV 路径，单 A100 定量对照见[硬件与算力平台](/ai-infra-reports/2026-12-12/hardware-status/)。更新权重、改变 KV 精度与开启自推测对应不同成本项，跨模型质量和成本排序需要同任务和同设备数据。[Qwen 模型目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen4Exp 补丁](https://api.github.com/repos/vllm-project/vllm/pulls/73459/files?per_page=100)
