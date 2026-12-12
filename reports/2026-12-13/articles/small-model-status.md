# 前沿小模型｜ZAYA 1.5 自推测解码实现合入 vLLM main

## 同一模型提草稿并自回归验证

vLLM #73426 在 12 月 12 日 21:54:41 UTC 合入 main。single_forward 与 double_forward 都用目标模型提草稿并自回归验证；第二条路径单独做草稿前向。相应配置与草稿头会影响图捕获及每请求暂存量。核算单实例显存可分别列常驻权重、注意力 KV、草稿工作区和图内存。[PR #73426](https://github.com/vllm-project/vllm/pull/73426) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/73426/files?per_page=100) · [同 head 的 single_forward 实现](https://raw.githubusercontent.com/vllm-project/vllm/e8c6e5819710292f7d3d0d6c9521d5f95db81e8e/vllm/models/zaya/nvidia/single_forward_speculator.py) · [同 head 运行配置](https://raw.githubusercontent.com/vllm-project/vllm/e8c6e5819710292f7d3d0d6c9521d5f95db81e8e/vllm/v1/worker/gpu/spec_decode/single_forward/config.py)

## 模型卡和 PR 测量的条件

模型卡列出 8.8B 基座总参数、1.3B 激活参数（含嵌入层），另有 0.67B 草稿头，完整 checkpoint 约 9.5B。模型卡单 B200 数字的范围是 decode-only。PR 作者列出本 head 的 GB200 验证，也列出 GB300、MI355X 和 MI350X 的较早提交验证；B200 未在该 PR 直接运行。前一期已收录权重背景和配方，本期据主线合入登记一次。[模型卡](https://huggingface.co/Zyphra/ZAYA1.5-8B-Diffusion/raw/main/README.md) · [Hub 元数据](https://huggingface.co/api/models/Zyphra/ZAYA1.5-8B-Diffusion) · [Zyphra 公告](https://www.zyphra.com/our-work/zaya1.5-8b-diffusion) · [vLLM 配套文章](https://vllm.ai/blog/2026-12-10-zaya1.5-8b-diffusion)
