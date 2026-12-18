# 模型架构｜Qwen4 草稿模型要读哪层表示、打开哪些分片

## 相同层号可以取出不同的表示

vLLM 的 Qwen4Exp 支持为 DSpark 和 DFlash 配置 aux_hidden_state。hc_mean 取多条 HC 流的平均，hc_mix 取混合后的注意力输入。草稿训练时若用的是平均值，推理时即便选对层号，也不能直接换成混合输入。这项改动通过覆盖参数白名单把 aux_hidden_state 传给草稿配置，目标模型专用的维度参数仍留在目标侧，缺少有效选择时会报配置错误。[PR #72364](https://github.com/vllm-project/vllm/pull/72364) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/72364/files?per_page=100)

作者的 5ae9207ce545 验证在隔离的 ARM64 CPU 环境中进行。GPU 上还应按训练配方逐层核对抽取结果，再测草稿接受率、单步时间和独立草稿缓存的峰值占用。

## MTP 启动时，11 个分片只打开 3 个

另一个改动针对文件读取。加载器先从权重索引判断分片中是否有 MTP 要用的张量，跳过只含目标模型参数的文件。作者的索引含 299,545 个张量，11 个分片只需打开 3 个。[PR #74647](https://github.com/vllm-project/vllm/pull/74647) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74647/files?per_page=100)

单机 TP8 的八个进程并行读取 CephFS，开启专家并行和专家权重过滤后，读取全部分片约需 188 秒，筛选后为 50.2 秒。未开专家权重过滤时的约 1,613 秒属于另一组基线。上述数据来自 v0.34.0 的等价运行时补丁，只计草稿加载。主线仅有单元测试，尚不能推断解码收益。

## 参数与发布边界

[Qwen4 BF16 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [FP8 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8/raw/96ea0a8503cae69ab63ba4710bce595e50d2998e/README.md)均列出 35B、激活 3B，另列 20B n-gram 嵌入和 2B MTP。设备驻留预算还要看精度、分片与共享方式。上面的加载对照没有分别证明这两种官方配置的收益。

[GLM 目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)首屏最近修改都早于主窗。GLM 官网与两个备用入口、Qwen 文章与研究入口、DeepSeek 新闻读取中断。[基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme)无法补齐公告，不能由此断定没有新发布。
