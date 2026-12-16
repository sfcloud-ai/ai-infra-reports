# 推理引擎｜vLLM 在握手和抢占时检查缓存能否复用

## vLLM

两端使用同一个模型名，也可能加载不同版本的权重。合入补丁为 vLLM 的 NIXL 握手增加主模型 revision 检查。两端都显式指定且已解析时，按提交比较。只有一端固定版本时，两端不匹配。双方都未指定时忽略 Hub 提交差异，握手通过也无法证明权重字节相同。补丁里的 code_revision 属于已有的草稿模型配置。[PR #70676](https://github.com/vllm-project/vllm/pull/70676) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/70676/files?per_page=100)

优先级调度还有一个更短的风险窗口。低优先级请求刚分配缓存块，同一步内就被抢占，尚未计算的块却已登记。补丁清除这些条目，防止后续同前缀请求误命中。作者在 macOS 离线配置与 CPU 替代环境中回归，专项从三败一过到四项通过，未提供 GPU 性能结论。[PR #73405](https://github.com/vllm-project/vllm/pull/73405) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/73405/files?per_page=100)

[关闭 PR 首页](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/599547518/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发行首页](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20)已越过主窗下界。发行首页未见窗内发布，默认分支提交未独立查全。

## SGLang

分离部署要分别检查主机里的稀疏缓存和回退时的草稿快照。[PR #43533](https://github.com/sgl-project/sglang/pull/43533) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/43533/files?per_page=100) 处理分层，[PR #44899](https://github.com/sgl-project/sglang/pull/44899) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/44899/files?per_page=100) 补齐独立池备份。容量与验证条件见[GPU 服务](/ai-infra-reports/2026-12-17/model-serving-gpu/)。[PR #58344](https://github.com/sgl-project/sglang/pull/58344) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/58344/files?per_page=100) 的主线移植见[单请求实测](/ai-infra-reports/2026-12-17/small-model-status/)。

[关闭 PR 首页](https://api.github.com/repos/sgl-project/sglang/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed) · [第三页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=3&per_page=100&sort=updated&state=closed) · [发行首页](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20)已越过主窗下界。发行首页未见窗内发布，未独立查全默认分支提交。vLLM、SGLang 和 LMSYS 的博客及备用入口均读取中断，文章更新情况待核。

## DeepInfer

[PR 首页](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed)已越过主窗下界，返回的 #113 和 #182 均无合入时间。[基础设施 README](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)只核对到索引，链接正文未逐篇复核，独立提交与发行列表仍缺。不能据此判断整个项目没有更新。
