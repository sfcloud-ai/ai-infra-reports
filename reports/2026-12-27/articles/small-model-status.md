# Qwen4 能加载哪些 LoRA 模块？

## 先区分激活规模和常驻权重

Qwen4-35B-A3B 的官方卡列出 35B 参数、每次激活 3B，另列 20B 的 n-gram 嵌入和 2B 的 MTP。做小显存部署预算时，不能只拿 3B 乘以每个参数的字节数。还要核对实际加载的模块、精度和适配器数量。[官方模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md)

## 从启动报错追到模型外层

SGLang 的 LoRA 管理器向外层模型查询目标模块和隐藏维度。此前加载时查不到 out_proj 的维度。#59505 让外层把两项查询交给文本模型，覆盖注意力、线性注意力、路由专家、共享专家和输出头。QSA 索引的 index_qk_proj、PLE 的 key_proj 和 value_proj 仍不能作为目标。这次合入只涉及加载适配器，不能据此判定权重首发。[PR #59505](https://github.com/sgl-project/sglang/pull/59505) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/59505/files?per_page=100)

## 怎样确认专家适配器真的生效？

作者在 BF16、TP1 下使用 rank 32 的 all-linear 适配器，LoRA 后端为 triton_v2，专家执行后端为 lora_triton。提示长度从 600 到 32K 词元，8 个提示的贪心解码都与训练框架逐词元相同。32K 预填充的对数概率对照报告 KL 为 0.00095。

把专家 LoRA 权重清零后，8 个结果全部失配。这项反向检查说明专家分支确实参与了计算。多卡一致性、切换延迟和并发吞吐仍需单独测量。原地换权重时还要处理[前缀缓存版本](/ai-infra-reports/2026-12-27/inference-engines/)。
