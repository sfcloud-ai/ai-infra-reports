# 模型架构｜DSA 多步草稿共用一份图元数据

SGLang 的 EAGLE 和 MTP 在多步生成草稿时，每一步都有自己的 DSA 注意力后端。若各步读取的 KV 长度相同，按同一批量反复建立调度表就会重复工作。现在两个及以上符合条件的后端由第一步建立图元数据，重放前只填一次调度与 top-k 计划。[PR #56653](https://github.com/sgl-project/sglang/pull/56653) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/56653/files?per_page=100)

## 哪些状态能共用

链式草稿会读到本轮此前生成的内容，不能假设每步看到同样长度。补丁也排除 KPool 元数据融合和自行覆盖 init_kernel_metadata 的后端。绕过初始化方法的 SAIL 多步后端同样不启用共享。这里共用的是图的执行计划，各请求的 KV、循环状态和模型权重仍需分别管理。[GLM 分层缓存的驻留位置](/ai-infra-reports/2026-12-17/model-serving-gpu/)

## 准备更快，逐词速度未必变快

作者在 GB300 上用 GLM-5.3 NVFP4 做开关对照，每组启动两次，用独立测试包装器按 500 轮窗口取准备时间中位数。每轮草稿的主机准备时间约少 0.035 毫秒，批量 16 的 GPU 准备区间缩短约 0.06 毫秒。批量 1 的端到端解码两组仍约为 463 token/s。关闭共享使用的环境变量已从该 PR 移除，复测时要核对具体代码版本。

## 模型发布核查

[GLM 目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)的最近修改均早于主窗。[DeepSeek 1214 模型卡](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/1589ebaad349c28fa53ee02584ff0b48c1728522/README.md)对应此前已报内容。GLM 官网和两处备用、Qwen 官网与备用及 DeepSeek 新闻读取中断，[基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme)不能补齐公告。目录时间也无法确认 API 开放时间。
