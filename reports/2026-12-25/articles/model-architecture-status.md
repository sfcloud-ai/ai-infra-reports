# 模型与架构：GLM-5.4 下载表分列两套权重，能否共用显存？

下载 GLM-5.4 时，两个标为 744B-A40B 的选项有不同的存储布局。智谱在 12 月 24 日 UTC 合入 [#196](https://github.com/zai-org/GLM-5/pull/196)（`a53c22b`），只改中英文 README，把原仓精度更正为 MXFP8，另列 GLM-5.4-FP8。[原仓配置](https://huggingface.co/zai-org/GLM-5.4/raw/main/config.json) 使用 1×32 权重块，[FP8 配置](https://huggingface.co/zai-org/GLM-5.4-FP8/raw/main/config.json) 为 128×128。

## 下载、发布和接口分别看

[FP8 仓初始提交](https://huggingface.co/api/models/zai-org/GLM-5.4-FP8/commits/8821d1de13c36c09d7eb89c3b5c95dc6d24599cd) 在 12 月 23 日 15:45:48 UTC，早于本次核查窗口。HF 元数据未显示访问门槛，许可标为 `other`，部署前需复核条款。[智谱研究页](https://www.zhipuai.cn/zh/research/164) 标 11 月 22 日，引擎文章标 12 月 23 日。首发时间和 API 链接实际生效时刻仍未核定。

下载表按总计 744B、激活 40B 标注，路由专家 256 选 8，另有 1 个共享专家。智谱正文称约 750B，vLLM 文章写总计 754B、激活约 32B。HF 三版 safetensors 的 total 均为 753,985,860,610，口径差异原因未明。[MXFP8](https://huggingface.co/api/models/zai-org/GLM-5.4)、[FP8](https://huggingface.co/api/models/zai-org/GLM-5.4-FP8)、[BF16](https://huggingface.co/api/models/zai-org/GLM-5.4-BF16) 的文件总量约为 780、757、1508 GB。逐卡驻留还取决于分片和运行时布局。

## 同一层再次执行，还要读哪些状态

78 个物理层展开为 106 次执行。第二遍既要稀疏读取第一遍的全历史，也保留自己的 128 词元滑窗。仅按物理层数估 KV 容易漏计。[LMCache #7750](https://api.github.com/repos/LMCache/LMCache/pulls/7750) 是文档验证，在 8 张 B300、TP8、0.6.0rc2 上注册了 21 个索引、78 个全历史 MLA 和 28 个滑窗。H200 还需要独立验证。

## 超配前做三项验收

- **分配与隔离**　按可见设备、拓扑与任务限额核对逐卡预算。用实际内核启动并加入邻居负载，观察超限和抢占。调度成功只能确认资源分配。
- **权重共享**　不同模型独立驻留。即使都是 GLM-5.4，也仅在修订、精度、分片布局与服务路径一致时评估共享。分别测第二实例启动及首实例退出后的显存与输出。
- **缓存管理**　权重共享不代表 KV 可共用。用 kvcached 验证多池分配和捕图，检查抢占后索引、滑窗与历史能否成组回收，再比对跨节点迁移前后的前缀命中与输出。

vLLM 采用专用镜像，[SGLang](https://www.sglang.io/blog/glm-5.4-day0-support) 列了特定构建与 H100、H200 配方，[DeepInfer](https://github.com/deepseek-ai/DeepInfer) 当前矩阵未列 GLM。原生启动结果不足以确认上述托管多实例组合可用。

## 本次核查的边界

三家 HF 列表各读最近 100 项，组织仓库各看 30 项。Z.ai 博客入口返回 404，详情页只返回动态外壳。Qwen 研究页同样只返回外壳，英文接口的 42 篇最晚标至 12 月 10 日，中文公告未查全。DeepSeek 官方动态页最新可见 9 月 10 日的 V4.1 Flash。三家 ModelScope 列表未能用 GET 查全，社交公告未独立核实，不能据此排除其他模型发布。

[下载表差异](https://api.github.com/repos/zai-org/GLM-5/pulls/196/files?per_page=100) · [vLLM 技术文章](https://raw.githubusercontent.com/vllm-project/vllm-project.github.io/main/_posts/2026-12-23-glm54-day0.md) · [智谱权重](https://huggingface.co/api/models?author=zai-org&sort=lastModified&direction=-1&limit=100) · [DeepSeek 动态](https://www.deepseek.com/news/)
