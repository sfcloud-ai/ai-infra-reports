# Qwen4 的 NVFP4 嵌入表，怎样边查边解码？

## 模型卡上的 3B 不能用来估算整张表

Qwen4-35B-A3B 原始模型卡列出 35B 参数、激活 3B，另列 20B 的 n-gram 嵌入和 2B 的 MTP。部署时要单独核算嵌入表的存储格式。NVIDIA 的 FP4-Local 检查点采用 ModelOpt 混合精度，其中 PLE 多元词嵌入表按 NVFP4 打包。[Qwen 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [NVIDIA 检查点](https://huggingface.co/api/models/nvidia/Qwen4-35B-A3B-FP4-Local)

SGLang 原先按未打包表分配空间，只复制权重分片，遇到每字节装两个值的权重就会形状不匹配。#63253 还加载每 16 个值共用的 FP8 缩放因子和整张量的 FP32 缩放因子。[PR #63253](https://github.com/sgl-project/sglang/pull/63253) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/63253/files?per_page=100)

## 只解码命中的行

新 Triton 内核在寄存器里解出 FP4 数值，应用两级缩放并排好输出，省去 eager PyTorch 分步处理产生的中间张量。作者在 H100 PCIe、CUDA 13.0、Triton 3.8.0 上，按批量 64、8 个头、头宽 128 测 PLE 解码查表，耗时从 202.0 降至 39.9 微秒。整次请求还包含其他层和调度开销，无法据此推算服务吞吐。

## GLM 三个仓库改了什么？

12 月 31 日的提交说明显示，BF16 和 FP8 仓设置图文转文本标签，默认仓修正文本生成标签。三条记录只能确认标签变更，不能作为新权重首发证据。[BF16](https://huggingface.co/api/models/zai-org/GLM-5.4-BF16/commits/54af0647b4d7f1a98bb4a8d46fb4045095508594) · [FP8](https://huggingface.co/api/models/zai-org/GLM-5.4-FP8/commits/71be587564e3239426c8e2aa674a4aae3b70006b) · [默认仓](https://huggingface.co/api/models/zai-org/GLM-5.4/commits/76230bee7e48092fc83695c3eace8090793b94c8)

GLM 博客原入口返回 404，另查[智谱研究页](https://www.zhipuai.cn/zh/research) · [官方更新记录](https://docs.z.ai/release-notes/new-released.md)。
