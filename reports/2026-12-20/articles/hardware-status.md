# 四张 Rubin 上，MegaMoE 的两段吞吐走向不同

SGLang #57345 在 Rubin 上按专家精度选择 MegaMoE 内核，接入 NVFP4、MXFP8 和 MXFP4。NVFP4 的 W4A16 路径仍限 Blackwell。选部署方案时需要同时核对权重和激活的精度。[PR #57345](https://github.com/sgl-project/sglang/pull/57345) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/57345/files?per_page=100)

## 同名后端，两套负载

作者用四张 Rubin 跑 DeepSeek-V4.1-Flash，采用 FP8 模型和 FP4 专家，TP4、注意力数据并行、EP4。下表以 main 同名后端为基准。[模型卡](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/1589ebaad349c28fa53ee02584ff0b48c1728522/README.md)

|改动范围|预填充总吞吐|解码每 rank 生成速率|
|---|---:|---:|
|仅 #57345|−5.6%|+0.6%|
|再加 #59218、#57346、#57347|−0.7%|+4.3%|

预填充测 256 并发，每请求输入 1,024 个词元、输出 1 个。解码测 1,024 并发，输入 128 个词元、输出 256 个。前一列统计全组总词元，后一列统计单个 rank 的生成速率，不能相加估算一次请求的提速。

## 部署时如何取舍

长输入服务要先复测预填充容量。若主要负载是持续生成，要确认镜像包含哪些后续改动，再对照每卡生成速率与请求尾延迟。组合的 4.3% 增幅不能单独归给精度分流。
