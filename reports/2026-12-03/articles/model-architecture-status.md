# 模型与架构：Qwen4Exp 的 QSA 环对齐共享注意力块

## 推测写入与仍开放的压缩组

vLLM #71242 于北京时间 12 月 2 日 18:35 合入。Qwen4Exp 的 QSA 原始 key 环要同时容纳仍开放的压缩组和一个推测步要写入的 token。旧逻辑按压缩组倍数取整，可能得到不能整除共享注意力块的容量，导致推测路径启动失败。新逻辑把容量向上取为二次幂，在全局块规划时由后端声明对齐，使用压缩组因子和原始环容量的最小公倍数。[原 PR 与设计说明](https://github.com/vllm-project/vllm/pull/71242) · [QSA 补丁和用例](https://api.github.com/repos/vllm-project/vllm/pulls/71242/files?per_page=100)

回归覆盖 16 个 draft token 对应的 32 行环，以及 attention 与 Mamba 混合规划。以压缩比 4 为例，作者列出的旧配置为 20 行，新配置为 32 行。核算长上下文或多实例时，需按并发请求和 QSA 层数算环的空间，另计压缩检查点和其他 KV。兼容修复覆盖所述启动与布局，商业型号、权重发布及跨实例缓存兼容仍要分别核验。[原 PR 的容量与验证条件](https://github.com/vllm-project/vllm/pull/71242)

## 官方权重和文章覆盖

三家 Hugging Face 公开权重目录的已读首屏均按 lastModified 越过主窗下界。固定 GLM-5.3-Flash 卡列 320B 总参数、18B 激活，DeepSeek-Coder-V2-Lite-Instruct 卡列 16B 总参数、2.4B 激活。这些是已知权重口径。DeepSeek、GLM、Qwen 的官方文章入口有连接重置，组织活动样本无法补齐官网正文。[GLM 权重目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [GLM 固定卡](https://huggingface.co/zai-org/GLM-5.3-Flash/raw/46a050bec13002ad29ee795c16e61cf4fa3c4a9c/README.md) · [DeepSeek 权重目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [DeepSeek 固定卡](https://huggingface.co/deepseek-ai/DeepSeek-Coder-V2-Lite-Instruct/raw/e434a23f91ba5b4923cf6c9d9a238eb4a08e3a11/README.md) · [Qwen 权重目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified)
