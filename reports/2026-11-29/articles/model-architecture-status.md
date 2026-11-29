# 模型与架构：DeepSeek 默认索引、Qwen4Exp FP8 Q 与 GLM 小批 MoE 的三项适配

## DeepSeek-V4.1-Flash 的默认索引路径

北京时间 11 月 29 日 02:33 合入的 vLLM #66352，在 SM100/103 的自动模式下让 BF16 预填充 logits 直接走 DeepSelect，省去转 FP32 的默认步骤。密集路径的 NaN 行返回 -1。显式选择的后端、解码和批次不变模式沿用各自路径。[原 PR](https://github.com/vllm-project/vllm/pull/66352) · [索引补丁](https://api.github.com/repos/vllm-project/vllm/pulls/66352/files?page=1&per_page=100)

作者使用两张 B300、TP2、DeepSeek-V4.1-Flash-1017 和 MXFP4 indexer cache。512K 前缀命中后，每个请求有 8,064 个新输入 token。四轮对照中中位首 token 时延降低 3.4% 至 5.3%。请求直接传 token ID，结果不含长文本分词。B200 上的 top-k 单核加速 1.71 至 7.31 倍来自另一组基准。[两组作者基准](https://github.com/vllm-project/vllm/pull/66352)

## Qwen4Exp 在预填充路径直接产出 FP8 Q

vLLM #70349 于 11 月 28 日 17:53 合入。NVIDIA 上的 FP8 cache 路径从融合准备算子产出 FP8 Q。SM100/103 的预填充可用 FlashInfer PrimTS，BF16 cache 仍使用 BF16 Q，AMD QSA 沿用原路径。前一期 #70187 处理的是解码内核的 split-K 和 PDL，这次改动涉及 Q 精度与预填充内核选择。[原 PR](https://github.com/vllm-project/vllm/pull/70349) · [实现](https://api.github.com/repos/vllm-project/vllm/pulls/70349/files?page=1&per_page=100)

在作者给出的指定 FP8-cache 预填充对照中，QSA 层相对 Triton 加速 2.6 至 3.9 倍，8K 预填充步骤耗时减少 10.8%。两组数字对应 PR 所列的测试配置和计时范围。[作者对照](https://github.com/vllm-project/vllm/pull/70349)

## GLM-5.3-Flash 在 gfx950 精简小批解码

SGLang #41871 于 11 月 28 日 16:35 合入。小批 MXFP4 MoE 可由专用内核直接读取 BF16 activation。稍大批次可在排序阶段一并写入首段 MXFP4 量化，少发起一次内核。适用范围为 gfx950 的 aIter 解码，具体选择还取决于中间维度、top-k 和批次大小。[原 PR](https://github.com/sgl-project/sglang/pull/41871) · [补丁与测试](https://api.github.com/repos/sgl-project/sglang/pulls/41871/files?page=1&per_page=100)

作者用 MI355X TP4、GLM-5.3-Flash MXFP4、70K 输入和 300 输出 token，在并发 4 时报告中位 token 间时延从 8.73 ms 降到 8.33 ms。该实验覆盖小批路径，未进入较大批次的排序融合区间。[实机条件](https://github.com/sgl-project/sglang/pull/41871)

## 官方目录与文章入口

GLM、DeepSeek 和 Qwen 的 Hugging Face 作者目录各读取按修改时间倒序的首屏 100 条，已查条目没有主窗内创建或修改。DeepSeek 新闻、GLM 博客和 release notes、Qwen 文章 API 和 Research 页面连接失败。当窗权重发布、可下载状态与模型质量须用对应公告、模型卡和评测核定。[GLM 目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified) · [Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified)
