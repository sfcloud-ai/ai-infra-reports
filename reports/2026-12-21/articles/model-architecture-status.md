# 索引缓存看精度，混合批次看填充后的形状

## SDSA 的两份索引

主模型量化到 NVFP4，MTP 头却可能没有量化。过去按索引投影层判断键的类型，预测头就可能继续用 BF16 存索引键，增加缓存占用。vLLM #74061 让自动值跟随每层的 KV 缓存类型。预测头默认沿用主模型 KV 类型，也可由 speculative_config.kv_cache_dtype 单设。[PR #74061](https://github.com/vllm-project/vllm/pull/74061) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74061/files?per_page=100)

部署时分别核对 sdsa_indexer_dtype 和 sdsa_mtp_indexer_dtype。若对应 KV 用 FP8，自动选择会启动失败，要显式选择 NVFP4 或 BF16。做容量评估时把这两份索引分别计入，避免只看主模型量化配置。

## ROCm 短卷积为何要分两次切

Qwen3.8-Flash-Next 的 PLE 在混合批次中把短请求补到最长长度，深度卷积可能超过 32 位索引范围。SGLang #46421 先沿行切分，单行仍超限再沿列切。作者以 94 行、宽 2,232 的输入比较，输出与两次半批结果拼接一致。这项检查只验证局部等价，不能代表全套 CI。

作者还用同一请求流做了服务对照，每组只启动一次。原镜像在预热时崩溃。采用首个提交 e05860c8ab 的测试版本与基线加 --prefill-max-requests 12 的规避方案均完成 384 个请求，输出吞吐分别为 2,325.7 和 2,323.3 tok/s。测试版另有两处未触发的分块下限保护，测试早于最终版本提前释放填充批次的改动。单次结果不足以判定吞吐优势。[PR #46421](https://github.com/sgl-project/sglang/pull/46421) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/46421/files?per_page=100)

## 权重与公告

[DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [GLM 目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)各读一页，均越过主窗下界。SCAIL-2 创建于 6 月，12 月 20 日有修改，[模型卡](https://huggingface.co/zai-org/SCAIL-2/raw/c572a39c7213ee28737d1f380795304e19d9843e/README.md) · [组织项目](https://api.github.com/orgs/zai-org/repos?direction=desc&per_page=100&sort=pushed&type=public)不足以确定当天首发。Qwen、GLM 和 DeepSeek 官方文章读取中断，社交渠道也未查全。

按总参数区分 30–80B 和 200–500B 档位，不能用单次激活量替代常驻权重。[DeepSeek V4.1 Flash 1214](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/1589ebaad349c28fa53ee02584ff0b48c1728522/README.md) · [GLM 5.3 Flash](https://huggingface.co/zai-org/GLM-5.3-Flash/raw/46a050bec13002ad29ee795c16e61cf4fa3c4a9c/README.md)仅供核对既有模型，未据此新增发布事件。
