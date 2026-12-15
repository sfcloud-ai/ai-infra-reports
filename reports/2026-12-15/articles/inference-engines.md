# 推理引擎｜SGLang 合批写穿备份，Mooncake 按请求分散传输

## vLLM

12 月 14 日（UTC）合入的两项改动分别影响主机传输与矩阵乘选择。抢占频率决定了[按需保存 KV](/ai-infra-reports/2026-12-15/model-serving-gpu/)能省掉多少写回，批量分布则影响[SM90 的 CUTLASS 路径](/ai-infra-reports/2026-12-15/hardware-status/)。本次关闭 PR 列表读到第二页，已跨过主窗下界。[第一页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [官方文章目录](https://vllm.ai/blog/archive)

## SGLang

**写穿备份移出请求结束路径。** 12 月 14 日（UTC）合入的 #40363 在树节点插入时加锁排队，到刷新时按祖先优先的顺序合批，每批对各主机池集中分配并向控制器提交一次写入。锁持续到确认返回。原先即使已经合并传输提交，调度线程仍要逐节点准备备份。[PR #40363](https://github.com/sgl-project/sglang/pull/40363) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/40363/files?per_page=100)

作者对照 3d4f0658d1 与 33460fafd7，在四张 GB300、Inkling-Small-NVFP4、TP4、MXFP8 KV 下测 128 路、每路 16 个计时轮次。工作集留在设备上，二级缓存只增加写穿成本。相对各轮一级缓存，平均吞吐损失从 1.97% 缩小至 0.43%。这组数字没有测驱逐后从主机回载的收益。

**让四个传输线程都能接到请求。** 同日合入的 #42163 处理单解码实例下目的会话端口相同、请求挤进同一队列的问题。先混合 bootstrap room 编号再对队列数取余，避免直接取余与预填充端数据并行分配重合。同一 room 的分块仍按先进先出传输。[PR #42163](https://github.com/sgl-project/sglang/pull/42163) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/42163/files?per_page=100)

作者用两台 GB300 节点经 MNNVL 运行 Qwen3.8-Flash-Next，预填充 TP1×PP4，解码 TP4/EP4 加 NEXTN。随机输入 8,192、输出 2 token，并发 32。每组跑三次，单卡 token/s 中位数为主线四队列 2,903.68、主线单队列 3,661.27、新版四队列 5,375.98。四队列的活跃线程从一个变四个。短输出放大了传输影响，长解码需单测。

关闭 PR 第三页有顺序异常，第四页跨过下界。[Qwen4 草稿头](/ai-infra-reports/2026-12-15/small-model-status/)只进专用分支。SGLang 和 LMSYS 博客原站均未取得正文，备用入口分别以 308 指回原址和返回 404。[第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [第四页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=4&per_page=100&sort=updated&state=closed) · [SGLang 博客](https://www.sglang.io/blog) · [备用入口](https://sglang.io/blog) · [LMSYS 博客](https://www.lmsys.org/blog/) · [备用路径](https://api.github.com/repos/lm-sys/lm-sys.github.io/contents/content/blog)

## DeepInfer

关闭 PR 首页跨过主窗下界，所读记录未见窗内合入。基础设施文章只核到 README，未查全历史链接。三仓均未独立查全主窗发布记录和默认分支提交，不能据此断言没有其他更新。[关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [官方目录](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
