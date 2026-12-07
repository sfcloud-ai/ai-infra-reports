# 前沿小模型｜Gemma 4 批量预处理与 Nemotron Decision 8B

## Gemma 4 多模态预处理合并批次

vLLM #60478 于北京时间 12 月 8 日 04:07 合入。视觉池化先按分辨率分组，再用批处理减少逐图开销，视觉和音频 RMSNorm 走直接 vllm_c 路径，视觉 2D RoPE 则另用一个 fused Triton 核。两处各自保留适用条件与回退。[原 PR、结果与实现范围](https://github.com/vllm-project/vllm/pull/60478) · [预处理与归一化补丁](https://api.github.com/repos/vllm-project/vllm/pulls/60478/files?per_page=100)

作者用 A100-SXM4-80GB、Gemma 4 E2B/E4B、非 eager、torch.compile 与 CUDA graphs，给请求分配不同多模态 UUID 以避开缓存命中。E2B 单图 prefill 1.25–1.35×、稳态多模态 1.16–1.25×，E4B 分别 1.13–1.22× 和 1.06–1.13×。视频池化最高 27.60× 来自组件基准，带缓存的整服务、多种并发及其他卡要分别比较。[作者模型、负载与组件表](https://github.com/vllm-project/vllm/pull/60478)

## Nemotron Decision 8B 的服务入口

SGLang #51364 于北京时间 12 月 7 日 17:04 合入。通过 systemone 和 decisions 提供 BF16、NVFP4 的非生成式决策接口。复用 Ministral3 主干的双向注意力，按 checkpoint 的 prompt、标签和校准处理，整题一次读取。作者在 B200 用一或四客户端运行 27 条用例，BF16 和在线 FP8 都通过。该验证口径与合入声明中的 NVFP4 支持分别记录。原 PR 另列 B300 的 NVFP4 选择、是非与打分检查，以及 GB10 的 NVFP4 基础冒烟。自动显存配置时，至少 60 GiB 默认 128K，显存较小、未知或显式设置 `--mem-fraction-static` 时默认 16K，`--max-prefill-tokens` 可覆盖。这里记录的是引擎接口和分项冒烟，长上下文精度及泛化还需任务集验证。[原 PR 与 B200 用例](https://github.com/sgl-project/sglang/pull/51364) · [接口、校准与资源配置补丁](https://api.github.com/repos/sgl-project/sglang/pulls/51364/files?per_page=100)
