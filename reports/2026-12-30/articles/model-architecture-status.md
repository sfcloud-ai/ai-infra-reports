# 模型与架构：Qwen4 如何让八行查询共读 KV 块

相邻查询如果选中了同一块历史内容，逐行处理就会反复读取。SGLang 于 12 月 29 日 09:40 UTC 合入 [#55526](https://api.github.com/repos/sgl-project/sglang/pulls/55526)（6573cd8a），为 Qwen4-35B-A3B 增加 SM90 内核。[实现](https://api.github.com/repos/sgl-project/sglang/pulls/55526/files?per_page=100) 先把相邻八行选中的块取并集，再用每行自己的掩码标出哪些块可见。共读节省的是重复访问，常驻 KV 字节不会因此减少。

## H200 上的加速取决于重叠程度

在 H200 上，16 个查询头、2 个 KV 头、头维 256，BF16，合成索引含 512 个四词元块及因果尾部。4K 新提示下，CUDA 图两轮平均单次调用从 Triton 的 1444.9 微秒降至 304.9 微秒。这里测的是内核。合入还不能确认默认启用、发版或 FP8 KV 支持。用真实长上下文复测时应先统计八行间的重叠率，再检查低重叠回退、空行、缓存槽寻址和工作区清零。

## 3B 激活量为什么不能用来配卡

[Qwen4 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/main/README.md) 将 35B 主体和 3B 激活分开列出，另有 20B n-gram 与 2B MTP。[配置](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/main/config.json) 为 40 层、256 个专家选 8，另有共享专家。[文件清单](https://huggingface.co/api/models/Qwen/Qwen4-35B-A3B) 列出 33 个权重文件，共 113,646,872,640 字节，许可为 Apache-2.0。激活量描述一次计算涉及的参数，文件大小也不能直接替代运行时峰值。

[DeepSeek-V4.1-Flash-1214](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/main/config.json) 为 40 层、384 选 6、共享 1，index_topk 为 512。[GLM-5.4](https://huggingface.co/zai-org/GLM-5.4/raw/main/config.json) 使用 glm_loop_text，78 层、256 选 8、共享 1，index_topk 为 2048。两者的[DeepSeek 权重清单](https://huggingface.co/api/models/deepseek-ai/DeepSeek-V4.1-Flash-1214) 和 [GLM 权重清单](https://huggingface.co/api/models/zai-org/GLM-5.4) 均公开。索引数只给出选择范围的线索，推不出整个缓存池容量。

三个既有模型均未在本次下载权重复测。第一步按模型分别实测 GPU 分配、隔离和峰值。不同模型不共享权重，同模型双实例要验证映射一致性和退出释放。托管缓存再独立核对索引、槽位与回收后的读写结果，单个稀疏内核通过不能证明多实例适配完成。

## 发布与权重的核查缺口

北京时间 12 月 29 日 06:20 至 30 日 06:20，按最近修改倒序核对 [Qwen](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)、[DeepSeek](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)、[Z.ai](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) 各 50 项，最近修改分别为 12 月 8 日、14 日和 23 日。另查三家组织各 30 项最近推送及 [Qwen4](https://api.github.com/repos/QwenLM/Qwen4/releases?per_page=5)、[DeepSeek-V3.2-Exp](https://api.github.com/repos/deepseek-ai/DeepSeek-V3.2-Exp/releases?per_page=5)、[GLM-5](https://api.github.com/repos/zai-org/GLM-5/releases?per_page=5) 发布列表。修改和推送时间都无法证明模型首发、API 开通或权重开放的时刻。

Qwen 研究页只有脚本，改查[英文文章](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai)，最晚为 12 月 10 日。[阿里云英文新闻](https://www.alibabacloud.com/en/press-room/alibaba-unveils-qwen4-max?_p_lc=1) 跳转后核到 Qwen4-Max 为 11 月 16 日。[DeepSeek 动态](https://www.deepseek.com/news/) 首项为 9 月 10 日。Z.ai 博客返回 404，另查[智谱研究](https://www.zhipuai.cn/zh/research) 首项为 11 月 22 日 GLM-5.4，[更新记录](https://docs.z.ai/release-notes/new-released.md) 可见最新为 8 月 26 日。ModelScope 列表需 PUT，本次 GET 未覆盖，社交公告和 Qwen 中文文章也未查全。现有材料不足以排除其他渠道有新发布。
