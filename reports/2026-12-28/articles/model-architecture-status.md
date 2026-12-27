# 路由专家用 NVFP4，共享专家保留 BF16，加载时怎样避免丢权重？

## 投影层名称为什么对不上？

RedHatAI 的 GLM-5.3-Flash-NVFP4 检查点通过忽略列表指定哪些权重保留原精度。34 个线性注意力层中，列表把 f_a_proj 和 f_b_proj 写在 forget_gate 下面，运行时却把这两项投影直接放在 self_attn 下。原先只有 NPU 路径处理了这段名称差异，CUDA 等平台构造模型时可能找不到匹配的量化配置。[PR #53086](https://github.com/sgl-project/sglang/pull/53086) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/53086/files?per_page=100)

SGLang #53086 把这条名称映射扩展到其他平台。验证这一步时，可以逐层对照忽略列表和实际构造的模块名，确认投影层没有被错误量化。

## 能启动的模型为何仍可能重复生成？

这份检查点采用两种精度。路由专家按 NVFP4 打包，共享专家保留 BF16。原先 CUDA 默认专家后端仍尝试融合，把共享专家的位置分配在量化权重里，加载时却丢掉了 BF16 权重。作者报告，简单算术提问也可能得到连续的感叹号。

修复后，模型在决定是否融合前检查量化配置，遇到不兼容布局就让共享专家单独运行。作者提供了按配置核查 34 层的结果和单元测试。实际部署还应检查加载后的共享专家权重和固定提示输出，另测吞吐。

本次记录的是 GLM-5.3-Flash 加载代码合入。GLM 博客原入口返回 404，另查[智谱研究页](https://www.zhipuai.cn/zh/research) · [官方更新记录](https://docs.z.ai/release-notes/new-released.md)。这次修复不能用来判断 GLM-5.4 的发布时间或表现。
