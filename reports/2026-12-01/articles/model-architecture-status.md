# 模型与架构：FlashInfer KDA 在预填充内部保存间隔检查点

## 前缀续跑从哪一份状态开始

vLLM #70664 于北京时间 11 月 30 日 16:12 合入。FlashInfer CuTe DSL KDA 在预填充内部可于 32 token 对齐的位置导出卷积状态和 recurrent 状态，稀疏 slot 只保存需要的检查点。启动阶段注册 JIT warmup。[原 PR](https://github.com/vllm-project/vllm/pull/70664) · [检查点与 warmup 实现](https://api.github.com/repos/vllm-project/vllm/pulls/70664/files?per_page=100)

作者在 B300（SM103）上使用 GLM-5.3-Flash 真权重与 Kimi-K3-8L dummy 验证前缀复用，将续跑结果与从头重算的 logprobs 对照。作者的单元、内核与 JIT 检查属于该 FlashInfer 路径。Kimi 的结果对应缩减层数及 dummy 权重，完整模型服务仍需独立证据。[作者验证范围](https://github.com/vllm-project/vllm/pull/70664)

## 已查权重目录与未覆盖的文章

GLM、DeepSeek、Qwen 的 Hugging Face 官方作者目录各按修改时间倒序读取首屏 100 条，所查范围无主窗内创建或修改。三家官网文章入口有实际连接失败。另查到的 GitHub 官方组织活动只是样本。ModelScope 权重列表未被此次查询覆盖，当前记录不能确定其他渠道的权重首发与可下载状态。[GLM 目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified)
