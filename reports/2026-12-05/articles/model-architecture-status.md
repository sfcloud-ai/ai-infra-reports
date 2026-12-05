# 模型与架构｜Qwen4 MoE 路径与 MiniMax M4 权重进度

## Qwen4 MoE 接入 vLLM

#71659 于北京时间 01:23 合入。vLLM 在现有 Qwen4Exp 上增加 `qwen4_moe` 配置和架构别名，复用视觉塔与预处理，并为 QSA 层新增 NVFP4 KV。PR 列出 SM100/103 的 FlashInfer PrimTS、SM89/90 的 FlashInfer 默认稀疏内核，以及 AMD 上的 AITER QSA 索引打分和融合 GDN prefill。这是该 PR 对适用路径的说明。vLLM 官方 Day 0 部署文章进一步区分，SM100/103 的小批量 decode 走 CAKE tcgen05，其余路径走 PrimTS，SM12x 走 CAKE。应在目标卡上分别验证模型加载、KV 精度选项与算子覆盖。[合入记录](https://github.com/vllm-project/vllm/pull/71659) · [补丁](https://api.github.com/repos/vllm-project/vllm/pulls/71659/files?per_page=100) · [vLLM 官方适配文章](https://vllm.ai/blog/2026-12-04-qwen4-35b-a3b)

Hugging Face 与 ModelScope 的定向 BF16、FP8 模型卡各自提供权重线索。模型卡更新时间与引擎合入分开记录。SGLang #55182 在截稿时仍开放，正文没有可引用的速度或质量实验。[HF BF16 卡](https://huggingface.co/Qwen/Qwen4-35B-A3B) · [HF FP8 卡](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8) · [ModelScope BF16 卡](https://modelscope.cn/models/Qwen/Qwen4-35B-A3B) · [ModelScope FP8 卡](https://modelscope.cn/models/Qwen/Qwen4-35B-A3B-FP8) · [SGLang 开放 PR](https://github.com/sgl-project/sglang/pull/55182)

## MiniMax M4 的参数口径

MiniMax 12 月 4 日官网公告所链接的项目给出 2.74T 总参数、每 token 激活 66B，提供 API 入口并预告后续发布权重。66B 描述单 token 的激活规模，驻留全部专家权重仍须按实际分片和量化布局评估。总参数也超出本报优先关注的 200–500B 区间。按截至本期的证据，部署容量、并行通信量和目标负载服务表现仍待实物验证。[官网公告](https://www.minimax.io/blog/m4) · [官方项目与权重说明](https://api.github.com/repos/MiniMax-AI/MiniMax-M4/readme)

Qwen 英文文章 API 实读 41 篇。Z.ai 博客原响应 HTTP 404，另读智谱研究页和 Z.ai 发布记录，两者的可见范围仍不足以覆盖原博客。[Qwen 英文文章 API](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai) · [博客原尝试入口](https://z.ai/blog) · [智谱研究替代入口](https://www.zhipuai.cn/zh/research) · [Z.ai 发布记录](https://docs.z.ai/release-notes/new-released.md)
