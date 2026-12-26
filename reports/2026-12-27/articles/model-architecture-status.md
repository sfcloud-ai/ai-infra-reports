# 长前缀在中途分叉，滑动窗口该留在哪一层？

两个请求共享一段长文，随后提出不同问题。即使完整注意力层命中了分叉前的全部 KV，滑动窗口注意力层仍要找回分叉前的最近一段状态。只留长文末端的窗口，第二个请求就可能得从更早的位置重算。

## 设备上保留中间窗口

SGLang #60652 的内部续点默认关闭。SGLANG_SWA_RESUME_POINT_INTERVAL 默认值为 0，配置与页对齐的词元间隔后，系统才在分块预填充过程中按网格保留中间续点，让共享前缀在内部节点分叉的请求有机会从那里继续。保留更多窗口也会占用设备缓存。衡量收益时，除了看匹配的前缀长度，还要统计实际跳过的计算量。[PR #60652](https://github.com/sgl-project/sglang/pull/60652) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/60652/files?per_page=100)

## 哪些窗口值得写到存储？

在 HiCache 的 L3 缓冲模式下，#60653 新增默认关闭的 SGLANG_SWA_INTERIOR_POINTS_L1_ONLY。开启后，距本次写入末尾至少一个窗口的内部续点可以只在设备保留滑动窗口。该节点的完整注意力 KV 仍会备份，提示末端的窗口也继续写入。设备淘汰后，从存储恢复同一内部前缀就可能需要重算窗口。[PR #60653](https://github.com/sgl-project/sglang/pull/60653) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/60653/files?per_page=100)

## 块末端也可能只是中途

#60828 让中途分块的检查点遵循同一选项，避免每个块结束都写一份窗口。乐观预填充让出执行时例外，重试需要这份状态，仍要备份。验证时可分别测设备热命中、驱逐后回载和中途重试的写入量与首词元延迟。[PR #60828](https://github.com/sgl-project/sglang/pull/60828) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/60828/files?per_page=100)

GLM 博客原入口返回 404，另查阅了[智谱研究页](https://www.zhipuai.cn/zh/research) · [官方更新记录](https://docs.z.ai/release-notes/new-released.md)。
