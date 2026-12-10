# 前沿小模型｜ZAYA 扩散推理配方已合入，实现仍在评审

## 哪一项已进入主线

12 月 10 日 17:36 UTC，vLLM 合入 #73429，给出单 GPU、TP1、BF16 检查点的运行配方。自推测可选单次或两次前向，也可关闭后走自回归。配方限定 B200、B300、GB200、GB300 与 H200 可选 FP8 KV。H200 还须遵循草稿阶段的 FlashAttention 3 与环境变量配置。[PR #73429](https://github.com/vllm-project/vllm/pull/73429) · [代码与补丁](https://api.github.com/repos/vllm-project/vllm/pulls/73429/files?per_page=100)

实现 PR #73426 在截稿时仍开放。文件列表只读到前 100 项，仍有下一页。实现提交 af228cdffc 仅在 GB200 上验证，B200 未实跑。配方 #73429 的 Result 另列七种硬件，作者用已发布的镜像在 GB300、GB200、H200 和 MI350X 验证，用较早镜像测试 B300、MI355X 和 DGX Spark。测试覆盖对话、流式响应、工具调用和推理解析。复现时要匹配镜像与代码版本。[配方 PR 的镜像验证分组](https://github.com/vllm-project/vllm/pull/73429) [实现 PR 状态](https://api.github.com/repos/vllm-project/vllm/pulls/73426) · [实现改动首页](https://api.github.com/repos/vllm-project/vllm/pulls/73426/files?per_page=100) · [vLLM 技术文章](https://vllm.ai/blog/2026-12-10-zaya1.5-8b-diffusion)

## 约 1.3B 激活参数怎样估算部署成本

厂商模型卡列出总参数 8.8B、激活参数含 embedding 为 1.3B，扣除 embedding 后为 0.75B，另有 0.67B 草稿头，检查点合计约 9.5B。估算显存时还要计入完整常驻权重、KV 和推测缓冲。现有功能测试不足以排出不同模式的质量成本顺序，复测可固定同一任务和硬件，对照三种模式的质量、输出吞吐与峰值显存。[Zyphra 模型卡](https://huggingface.co/Zyphra/ZAYA1.5-8B-Diffusion/raw/main/README.md)

厂商公告与引擎文章只标 12 月 10 日。模型仓创建于 12 月 9 日 13:01 UTC，修改于 12 月 10 日 21:47 UTC。创建早于本期主窗，修改时间也不足以确定权重首次发布时刻。[厂商公告](https://www.zyphra.com/our-work/zaya1.5-8b-diffusion) · [模型仓元数据](https://huggingface.co/api/models/Zyphra/ZAYA1.5-8B-Diffusion)
