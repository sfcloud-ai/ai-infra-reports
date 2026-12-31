# 相同层号指向不同缓存，Mooncake 如何区分？

## vLLM

主线合入分别处理 Mamba 回载、滑动窗口补存与文件系统写回，见[混合缓存的三处边界](/ai-infra-reports/2027-01-01/model-serving-gpu/)。GitHub 上 v0.36.0 的发布时间是 12 月 25 日 10:21:27 UTC，仅属 168 小时回看。不能据此认定这些改动已进入发行包。[发布记录](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [安装包](https://pypi.org/pypi/vllm/json)

## SGLang

完整注意力池和滑动窗口池都可能从第 0 层开始编号。相同层号和头号在两池里指向不同字节。#55543 把注意力类型写入 Mooncake 混合缓存的命名空间，单池继续沿用原编码。统一键把同一块中的 K 和 V 合为一个对象。只有每个秩、每个池、每页恰好一块时，对象数才减半。新路径限 PP1 的完整池与滑窗池组合，不支持混合流水并行和打包草稿层。[PR #55543](https://github.com/sgl-project/sglang/pull/55543) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55543/files?per_page=100)

权重快照也需要辨认布局。#63205 支持 CUDA 上未量化 FP16、BF16 的 Qwen3 稠密和 MoE 快照。显存映射成功之后还要按模型类检查处理后的布局，对照每个秩的放置指纹与全局专家表。MoE 必须固定专家位置并使用标准分发器。动态重平衡可能改写共享权重，仍不支持。[PR #63205](https://github.com/sgl-project/sglang/pull/63205) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/63205/files?per_page=100)

v1.0.1 的 GitHub 发布记录在 12 月 22 日，PyPI 安装包上传于 12 月 19 日，均早于本次七天回看。[发布记录](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [安装包](https://pypi.org/pypi/sglang/json)

## DeepInfer

已关闭 PR 列表最新更新时间为 12 月 18 日。仓库说明提供项目背景，技术文章与提交记录仍未查全，不能由列表推断整个项目没有更新。[已关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [仓库说明](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
