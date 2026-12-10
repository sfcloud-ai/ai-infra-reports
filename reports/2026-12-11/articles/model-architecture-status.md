# 模型与架构｜Mamba2 将循环状态压到 8 位后能多接多少请求

## 一份循环状态如何供读写共用

Mamba2 需要在每次解码后保存循环状态。12 月 10 日（UTC）合入的 vLLM #52962 为 `--mamba-ssm-cache-dtype` 增加 INT8 和 FP8，默认精度保持原设置。每个 (head, head_dim) 行另存一个 FP32 缩放值。预填充写入检查点，解码递推和读出共用这份状态，前缀缓存复制时连同缩放页一起搬运。卷积状态和 ReplaySSM 的额外记录仍单列，注意力 KV 与模型权重需分别核算。[PR #52962](https://github.com/vllm-project/vllm/pull/52962) · [代码与补丁](https://api.github.com/repos/vllm-project/vllm/pulls/52962/files?per_page=100)

## 容量和速度要分开测

接口调整前，作者在提交 927e98f 上用单张 GB300 测试 Nemotron-3-Super-120B-A12B-NVFP4，采用 FP8 KV 和 natural MTP3，测试规模为 4,096 个 GSM8K 请求 × 256 token，每种格式跑两次。固定 160 GiB 缓存，FP16 可接纳 1,221 个请求，两个 8 位格式均为 2,001 个。在各自接纳上限，FP8 解码吞吐相对 FP16 变化约 +0.25%，INT8 约 −3.64%。服务验证应同时比较相同并发与各自容量上限下的吞吐、尾延迟和前缀复用正确性。

8 位路径要求 BF16 激活，Mamba2 的 head_dim 为 64、state_size 为 128。当前路径由 Triton 预填充、FlashInfer ReplaySSM 解码。单 GB10 的单元和端到端用例测于分支提交 914b4eb574，合入时的 head 已是 05ea679，TP1 前缀测试用 Nemotron 3.5 Lightning 30B A3B NVFP4。H100/B200 CI、TP2 及 8 位状态与 MTP 组合的端到端覆盖仍缺。[作者分版本测试记录](https://github.com/vllm-project/vllm/pull/52962)

## 官方模型资料的覆盖范围

本次核对 Qwen、DeepSeek 和 GLM 的模型目录及相关官方入口。智谱博客返回 404，另读了智谱研究页和 Z.ai 发布说明，博客覆盖仍有缺口。[Qwen 模型目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 博客](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai) · [DeepSeek 模型目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 文章](https://www.deepseek.com/news/) · [GLM 模型目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱博客](https://z.ai/blog) · [智谱研究页](https://www.zhipuai.cn/zh/research) · [Z.ai 发布说明](https://docs.z.ai/release-notes/new-released.md)
