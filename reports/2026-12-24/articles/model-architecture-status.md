# GLM-5.4 的 78 层权重，如何执行 106 次？

北京时间 12 月 23 日 19:14:40，智谱在 GLM-5 仓库合入 #193。BF16 和 MXFP8 权重仓最早可见提交分别为 19:21:19 和 19:21:22。两个仓库的目录创建日期早至 12 月 1 日，不能拿来认定权重开放时间。公告和 API 页面读取中断，未核实对外发布和接口开放时刻。[官方提交记录](https://api.github.com/repos/zai-org/GLM-5/commits?per_page=30&since=2026-12-22T22%3A20%3A00Z&until=2026-12-23T22%3A20%3A00Z) · [仓库说明](https://api.github.com/repos/zai-org/GLM-5/readme) · [BF16 提交](https://huggingface.co/api/models/zai-org/GLM-5.4-BF16/commits/a546af7b525aac32187222e5fcff6a67ed960a08) · [MXFP8 提交](https://huggingface.co/api/models/zai-org/GLM-5.4/commits/e123c583d8cea643b7fec941d9b4b925a4ca4c2b)

## 同一段权重执行两遍

[BF16 配置](https://huggingface.co/zai-org/GLM-5.4-BF16/raw/a546af7b525aac32187222e5fcff6a67ed960a08/config.json) · [MXFP8 配置](https://huggingface.co/zai-org/GLM-5.4/raw/e123c583d8cea643b7fec941d9b4b925a4ca4c2b/config.json)都将文本主干拆成三段。前段 26 层和末段 24 层各走一遍，中间 28 层走两遍。多出的 28 次层执行增加了计算工作，却复用同一组中段权重。

![GLM-5.4 文本主干有 78 个独立层，前 26 层一次，中间 28 层两次，末 24 层一次，共执行 106 层次。](assets/loop.png)

[vLLM 技术文章](https://vllm.ai/blog/2026-12-23-glm54-day0)列总参数 754B，每次激活约 32B。[MXFP8 模型卡](https://huggingface.co/zai-org/GLM-5.4/raw/e123c583d8cea643b7fec941d9b4b925a4ca4c2b/README.md) · [BF16 模型卡](https://huggingface.co/zai-org/GLM-5.4-BF16/raw/a546af7b525aac32187222e5fcff6a67ed960a08/README.md)中的 2T–3T 描述作者对能力水平的比较。不能把这个数字当成参数量，也不能用激活量估算全部驻留权重。

## 超配前先验证三件事

- **资源隔离**。[BF16 文件目录](https://huggingface.co/api/models/zai-org/GLM-5.4-BF16/revision/a546af7b525aac32187222e5fcff6a67ed960a08) · [MXFP8 文件目录](https://huggingface.co/api/models/zai-org/GLM-5.4/revision/e123c583d8cea643b7fec941d9b4b925a4ca4c2b)各列 282 个 safetensors 文件。本次只查了元数据。先按实际分片加载一份，量每卡权重、图和工作区峰值，再以隔离配额并发压测。
- **实例间共享**。模型内部循环不证明两个进程共享权重。固定同一精度、版本和切分，比较启动第二实例前后的物理占用，再检查单实例退出后其余请求能否继续。
- **状态与缓存**。需核对两轮执行的缓存寻址。用相同长提示分别做完整重算、前缀命中和卸载恢复，逐步比较输出，未通过前不提高超配比。

[两份 GLM-5.4 部署配方](/ai-infra-reports/2026-12-24/inference-engines/)可用于选择起测环境。[Qwen](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)模型目录按各自时间字段核查，部分官网和替代入口未读通。
