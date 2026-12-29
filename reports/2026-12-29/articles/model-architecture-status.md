# 模型与架构：MAGI-2 提交 482B 权重，GLM-5.3 压缩检索索引

## MAGI-2 的 27B 与 482B 分别决定什么

先看许可。即使只做内部评估，营利机构也须另获书面许可。北京时间 12 月 28 日 22:07:46，Sand AI [提交推理代码](https://api.github.com/repos/SandAI-org/MAGI-2/commits?per_page=100)（bb7cae9e）。23:57:01，[权重提交](https://huggingface.co/api/models/sand-ai/MAGI-2/commits/43a3c128df8df62625dde2742306ce401c3cef34)（43a3c128）可查。[模型库](https://huggingface.co/api/models/sand-ai/MAGI-2)公开可见，未设访问门槛，[代码仓库发布列表](https://api.github.com/repos/SandAI-org/MAGI-2/releases?per_page=100)为空。12 月 20 日的建库日期和上述提交时间都不足以确定首次开放或 API 上线时间。

[官方模型卡](https://huggingface.co/sand-ai/MAGI-2/raw/main/README.md)列出 482B 总参数，每个 token 约激活 27B。LMSYS 文章采用约 28B 的口径。40 层扩散 Transformer 的第 2 至 37 层中，每个头从 256 个专家中选 8 个。音视频和文本对齐到同一时间轴，经过 16 步去噪。稀疏激活减少单次参与计算的参数，但部署仍要容纳 41 片、约 965 GB 的 BF16 主体权重，另有 Qwen3.5-27B 文本编码器和音视频编解码器。

[参考实现](https://github.com/SandAI-org/MAGI-2)每卡主体约 146 GB，峰值约 195 GB，要求八张约 240 GB 的卡。把这套实现原样搬到每卡 141 GB 的机器上，连主体都放不下。

## H200 和 B300 各自验证了什么

两篇技术文章都标注 12 月 29 日，未给出含时区的发布时间。以下结果用来说明适配路径。

- [SGLang Diffusion 团队文章](https://www.lmsys.org/blog/2026-12-29-magi-2-day0-support/)在八张 H200 上生成 10 秒、720p、250 帧视频和 44.1 kHz 立体声，去噪 16 步。从预热后计至解码结束，排除冷装载和 MP4 封装。BF16 参考、Balanced FP8 加缓存、Fast Sol D4 分别耗时 269.0、179.0、115.5 秒，Fast 峰值为 114.5 GiB。复测还要核对音频保真度。
- [vLLM-Omni 文章](https://vllm.ai/blog/2026-12-29-magi2-day0)在八张 B300 上固定同一段十秒咖啡馆提示，把 FlashInfer 路由专家从 BF16 改为 NVFP4，峰值减少 84.01 GiB，耗时从 113.36 秒变为 111.58 秒。每种配置只跑一次，不能和 H200 结果直接排名。

## 现有超配方案能否用

尚无证据说明现有多实例组合能直接复用，也未核实通用引擎稳定版支持。DeepInfer 支持矩阵未列 MAGI-2。取得许可后可依次验证三件事。

- 资源隔离。先核设备可见性、分片同步、并行拓扑和专家工作区，固定分配限额，再观察双实例抢占与峰值余量。
- 权重共享。不同模型独立加载。仅同一修订、量化布局及分片才考虑共享。逐项核对进程初始化与退出、IPC、驱动、多进程服务、量化后处理和计算图地址。
- 状态管理。按去噪步跟踪中间状态的分配、回收、卸载和迁移，并保留原生回退对照。自回归 KV 的线性估算、前缀复用和托管缓存接入均需另行验证。

## GLM-5.3 的索引变小，整池容量增加约 3.1%

12 月 28 日合入的 [vLLM #61985](https://api.github.com/repos/vllm-project/vllm/pulls/61985)（72143083）在 ROCm gfx950 加 AITER 路径提供可选 MXFP4 索引键和查询，默认仍用 FP8。[融合路径](https://api.github.com/repos/vllm-project/vllm/pulls/61985/files?per_page=100)在归一化与旋转时完成量化，复用分页打分，MTP 草稿跟随目标精度。

在 MI355X、TP4、修订 9cd816d16、AITER 0.1.32 下，GLM-5.3-Quark-MXFP4-AttnFP8 的整池容量从 3426048 增至 3531648 个 token。压缩只作用于部分状态，不能按索引位宽等比例放大整池。

[GLM-5.3](https://huggingface.co/zai-org/GLM-5.3/raw/main/config.json) 用 32 个 128 维索引头筛选前 2048 项。32K、64K、120K 下的口令、多键和多值检索每格 20 个提示，两组均全中。测试在同节点不同卡上每点各跑一次，合成任务已触顶，短 GSM8K 又不会触发筛选。下一步应在超过 2048 项的更难检索中检查质量，按 64 或 128 token 页核对迁移和回收时的精度元数据。[DeepSeek-V3.2](https://huggingface.co/deepseek-ai/DeepSeek-V3.2/raw/main/config.json) 有 64 个 128 维索引头，同样筛选 2048 项，因缺权重未在新修订重跑。旧结果不能替代新实测，H100 和 H200 兼容性也待验。

## 官方渠道覆盖缺口

北京时间 12 月 28 日 06:20 至 29 日 06:20 的核查中，Z.ai 博客入口返回 404。改查[站点地图](https://z.ai/sitemap.xml)、[智谱研究](https://www.zhipuai.cn/zh/research)和[更新记录](https://docs.z.ai/release-notes/new-released.md)，后两者首条或最新可见日期分别为 11 月 22 日、8 月 26 日。Qwen 研究页只返回脚本外壳，[英文接口](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai)的 42 篇文章未排序，最晚日期为 12 月 10 日。[阿里英文公告](https://www.alibabacloud.com/en/press-room/alibaba-unveils-qwen4-max?_p_lc=1)重定向后可读，未补齐中文文章。

分别查了 [GLM](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)、[DeepSeek](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)、[Qwen](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) 按修改时间排序的前 50 项和三家 GitHub 组织按推送时间排序的前 30 项。修改和推送时间均不能确定首发。三家的 ModelScope 列表需 PUT，本次 GET 未覆盖，社交公告也未独立核实。因此无法排除另有新发布或权重开放。
