# 模型与架构：DeepSeek 前缀命中后，旧组号怎样导致查表出错？

一条 468 词元的提示命中了 448 个词元的前缀，模型却频频答错。DeepSeek-V4.1-Flash-1214 的滑窗长 128，回放从位置 320 开始。把键放在 317、值放在 321，刚好跨过边界，问题就浮现出来。

## 显存估算留下了过期的组号

第二个流水段在估算时有 22 个缓存组，正式服务时只剩 9 个。旧记录仍指向第 0 组的滑窗，可复用前缀却在第 7 组。vLLM 于 12 月 30 日 13:23 UTC 合入 [#77604](https://api.github.com/repos/vllm-project/vllm/pulls/77604)（77d4caa0），在[重新绑定缓存时清除回放元数据](https://api.github.com/repos/vllm-project/vllm/pulls/77604/files?per_page=100)，避免沿用旧映射。

8 张 H100 80GB，TP4、PP2，分层为 19 和 21，开启前缀缓存、图显存估算和专家并行，关闭可扩展 KV。128 张合成表各命中两次，跨界查表答对数由 15/256 升至 256/256。把键值都移到边界后方的 323 和 327，两版均为 254/256。这是带诊断代码的定向回归，不能推断一般问答准确率。

## 超配要分别验收三件事

[DeepSeek 配置](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/main/config.json) 为 40 层，每次从 384 个专家选 6 个，另有 1 个共享专家，索引上限为 512。[GLM-5.4](https://huggingface.co/zai-org/GLM-5.4/raw/main/config.json) 为 78 层，256 选 8，另有 1 个共享专家，索引上限为 2048。两者的总参数和激活参数尚未核定。不能拿专家数直接折算显存。

[Qwen4-35B-A3B 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/main/README.md) 标的是主体 35B、激活 3B，另有 20B n-gram 和 2B MTP。[配置](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/main/config.json) 为 40 层，256 选 8，另有共享专家。[权重文件](https://huggingface.co/api/models/Qwen/Qwen4-35B-A3B) 合计 113,646,872,640 字节，不能按 3B 估算驻留量。这些已有模型用于比较部署条件。

- GPU 分配和隔离仍待验证。先核设备可见性、互联拓扑与驱动，再用两实例争抢显存，检查异常是否只影响超额实例。
- 不同模型不共享权重。同一模型同版本、精度和并行布局才值得试共享。检查主从初始化、量化后处理、图捕获、MPS 和 IPC 句柄在进程退出后的释放。
- kvcached 缓存托管仍需适配。按各层布局验证分配、扩容、分片、传输、回迁和释放。逐次重建后对照冷启动、首次命中、重复命中及清空后的输出，核对组号与回放范围。原生回退成功也要另测多实例隔离。

## 公告和权重的覆盖缺口

[Qwen-Image-3.5 公告](https://qwen.ai/blog?id=qwen-image-3.5) 介绍统一生成与编辑、最多 10 张参考图及原生透明通道。[中文](https://qwen.ai/api/v2/article/retrieval?language=zh-CN&type=qwen_ai) 和 [英文](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai) 接口各读到 43 篇，公告日期字段均指向北京时间 12 月 30 日 16 时，正文和网页分享元数据却写 29 日。研究主页只返回脚本框架，两条旧站链接返回 404。首发时刻未定，本期不计为新发布。尚未实测 API，架构、参数、正式权重、许可和引擎适配均待核，暂缺本地超配依据。[Qwen4-Max 新闻稿](https://www.alibabacloud.com/en/press-room/alibaba-unveils-qwen4-max?_p_lc=1) 则注明 11 月 16 日。

GLM 博客返回 404。补查[站点地图](https://z.ai/sitemap.xml)、[研究页](https://www.zhipuai.cn/zh/research) 和[更新记录](https://docs.z.ai/release-notes/new-released.md)，可见 11 月 22 日 GLM-5.4 与 8 月 26 日 GLM-5.3-Flash，文章序列仍不完整。[DeepSeek 动态](https://www.deepseek.com/news/) 最新可见 9 月 10 日。

三家在 Hugging Face 均按修改时间查 50 项，已越过窗口下界。首项修改日期分别为 [DeepSeek](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) 12 月 14 日、[Qwen](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) 12 月 8 日、[GLM](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) 12 月 23 日。又按推送时间各查 30 个仓库（[DeepSeek](https://api.github.com/orgs/deepseek-ai/repos?sort=pushed&per_page=30)、[Qwen](https://api.github.com/orgs/QwenLM/repos?sort=pushed&per_page=30)、[GLM](https://api.github.com/orgs/zai-org/repos?sort=pushed&per_page=30)），[DeepSeek-V3.2-Exp](https://api.github.com/repos/deepseek-ai/DeepSeek-V3.2-Exp/releases?per_page=5)、[Qwen4](https://api.github.com/repos/QwenLM/Qwen4/releases?per_page=5) 与 [GLM-5](https://api.github.com/repos/zai-org/GLM-5/releases?per_page=5) 的发布列表均为空。修改和推送时间都不能证明首次开放权重。三家的 ModelScope 列表需 PUT，现有查询未覆盖，社交公告也未独立核实。这些证据未能确认总参数 30–80B 或 200–500B 的窗口内首发。
