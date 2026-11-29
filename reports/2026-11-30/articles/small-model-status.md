# 前沿小模型：vLLM 接入 MiniCPM5-15B-A2.5B 推理

vLLM #69127 于北京时间 11 月 29 日 17:51 合入。补丁接通带门控的 GQA、FP32 sigmoid MoE 路由与 DSpark，并支持 BF16 与 GPTQ INT4。GPTQ INT4 要求 AWQ GEMM 布局，group size 为 128。[原 PR](https://github.com/vllm-project/vllm/pull/69127) · [模型与测试改动](https://api.github.com/repos/vllm-project/vllm/pulls/69127/files?page=1&per_page=100)

15B 是总参数，2.5B 是激活参数。驻留显存需按总权重、实际精度、分片方式与运行状态计算。本期可核到的是引擎适配。作者在 H800 的 TP2、TP4、BF16 与 GPTQ INT4 设置中完成所列 24 个推理请求。三条测试提示在相同设置下开关 DSpark 的 token ID 一致。两项线上初始化测试因测试时 checkpoint 尚未发布而跳过，本期未核到可下载权重或跨模型质量对照。[作者验证记录](https://github.com/vllm-project/vllm/pull/69127)

Qwen 的 Hugging Face 官方作者目录按修改时间倒序读首屏 100 条，所读范围内无主窗创建或修改。该目录与 MiniCPM5 的适配各保留自己的证据范围。[Qwen 官方目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=100&sort=lastModified)
