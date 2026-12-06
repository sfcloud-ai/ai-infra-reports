# 前沿小模型｜RDNA int8 输出头的时延与显存取舍

vLLM #63402 于北京时间 12 月 5 日 23:57 合入。输出层 `lm_head` 增加静态每通道和每 32 个输入通道一组的 int8 weight-only 布局。RDNA 路径上短 decode 批量在 M≤5 且激活可放进 LDS 时进入 HIP，其余形状走 Triton。对 tied 权重，仍需为输入 embedding 保留高精度权重。[原 PR 与形状适用范围](https://github.com/vllm-project/vllm/pull/63402) · [布局、HIP 路径和输出头补丁](https://api.github.com/repos/vllm-project/vllm/pulls/63402/files?per_page=100)

作者在 gfx1151 Strix Halo 比较 Qwen3-4B W4A16，固定每臂 KV 预算、128 输入/128 输出、单并发。每次运行 10 个随机请求，每臂三次，表格取各运行 TPOT 中位数的中位数。关闭输出头量化为 13.00 ms，静态每通道为 11.40 ms，组大小 32 为 11.52 ms。原表总权重占用从 2.50 GiB 增至 2.87／2.89 GiB。[同构建测试条件、TPOT 与驻留表](https://github.com/vllm-project/vllm/pull/63402)

主要性能表来自 rebase 前的原测试提交。作者在 rebase 后对 128/128 场景做单次抽查，该抽查和原表各自保留。启用范围写到 gfx11/12，实测硬件是 gfx1151。另一个 Qwen3.6-35B-A3B 的 AIME teacher-forced 测量只为该配置提供证据，Qwen3-4B 的生成质量须另测。[提交边界与另一个模型的质量测试](https://github.com/vllm-project/vllm/pull/63402)
