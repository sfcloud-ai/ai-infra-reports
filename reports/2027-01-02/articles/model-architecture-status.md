# 提前搬运 Qwen4 专家权重，该让哪一层预测？

## 下一层路由器需要怎样的输入？

Qwen4 的每一层用各自的混合方式把四路残差合成前馈网络输入。旧方案直接把当前层混合后的结果交给下一层路由器。#59402 保留当前的四路残差，先按下一层前馈网络的方式混合，再预测需要提前复制的专家。[PR #59402](https://github.com/sgl-project/sglang/pull/59402) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/59402/files?per_page=100)

复制利用率按实际用到的复制次数除以全部复制次数计算。作者使用 RTX 5080 16GB、62 GiB 主存、RadixArk Qwen4-35B-A3B-NVFP4、32 个驻留专家，单请求、开启 CUDA Graph、关闭 NEXTN。每种设置启动两次服务，每次跑两轮，每轮 12 个提示。客户端统计首个流式数据块之后的词元数与解码时间。关闭预复制、旧预测、新预测的均值依次为 61.16、63.00、64.91 词元/秒。新预测比关闭时多用 40 MiB 显存。

![RTX 5080 早期单请求对照，关闭 NEXTN。旧预测与新预测的复制利用率分别为 43.1% 和 63.1%，客户端解码分别为 63.00 和 64.91 词元/秒，最终基线未复测。](assets/experts.png)

## 这些数字对应哪个版本？

性能实验在 59ae48e718 上应用补丁，用临时开关切换基线，环境为 torch 2.14.0+cu130，仓库固定版本为 2.15。GSM8K 前 200 题另在 c7c5f214ae 加补丁后比较。两项实验均未在最终基线 99092dd9cb 重跑。NEXTN 四行验证会跳过这些连接上的预复制，不能套用单行收益。[RTX 5090 的多请求分派](/ai-infra-reports/2027-01-02/small-model-status/)另有独立对照。

## GLM-V 仓库只改了许可和说明

主窗提交修改 LICENSE 和 README，说明指向 GLM-5，只能确认文档和许可更新。[提交记录](https://api.github.com/repos/zai-org/GLM-V/commits?per_page=100&since=2026-12-31T22%3A20%3A00Z&until=2027-01-01T22%3A20%3A00Z) · [文件差异](https://api.github.com/repos/zai-org/GLM-V/commits/38ece76ef6be9e7d4f051eac4145af4271f81dee) · [仓库说明](https://raw.githubusercontent.com/zai-org/GLM-V/38ece76ef6be9e7d4f051eac4145af4271f81dee/README.md)。GLM 博客索引返回 404，另查[智谱研究页](https://www.zhipuai.cn/zh/research) · [官方更新记录](https://docs.z.ai/release-notes/new-released.md)。
