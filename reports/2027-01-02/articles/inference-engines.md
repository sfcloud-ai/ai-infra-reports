# 暂停服务保留请求，为什么清不掉 KV 缓存？

## vLLM

keep 模式要保留请求，但进入等待队列的请求也可能持有缓存块。连接器尚在加载或刚加载完时，旧逻辑只抢占运行中的请求，清缓存可能返回 HTTP 500，引擎仍处于暂停状态。[PR #77969](https://github.com/vllm-project/vllm/pull/77969) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/77969/files?per_page=100)

#77969 在要求清缓存时继续推进到在途加载完成，将已加载的等待请求纳入抢占。恢复时保留已生成的词元并重新查找 KV。不清缓存的暂停不会等加载完成。预填充和解码分离时，应先暂停解码端。重叠暂停尚未覆盖。进程内调用 sleep(mode="keep") 时，如果同时重置连接器且 KV 仍在加载，仍会抛出异常。

作者在 H200 上跑 Qwen3-0.6B，请求发出后 0–80 毫秒内触发暂停或休眠。NIXL 一组预填充配一组解码，暂停解码端的失败次数从 9 次中的 8 次降至 0 次。CPU 卸载普通组从 17/18 降至 0/18，另测的 DP=2 组从 16/18 降至 0/18。

#78591 解决插件构造前的默认值选择。文件系统和对象存储类声明背压配置，子类可继承，显式配置优先。作者给文件系统子类和未改动的 Metal 插件各触发三次失败回调，两者均在第三次报告背压。该检查只验证触发条件。[PR #78591](https://github.com/vllm-project/vllm/pull/78591) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/78591/files?per_page=100)

## SGLang

本期可核的主线变动包括[MI455X 启动兼容](/ai-infra-reports/2027-01-02/hardware-status/)和[RTX 5090 小批量分派](/ai-infra-reports/2027-01-02/small-model-status/)。SGLang v1.0.1 和 vLLM v0.36.0 的 GitHub 发布时间均早于 168 小时回看下界。两家 PyPI 返回记录中未见主窗上传，主线合入不能证明已发版。[SGLang 版本](https://api.github.com/repos/sgl-project/sglang/releases?per_page=20) · [安装包](https://pypi.org/pypi/sglang/json) · [vLLM 版本](https://api.github.com/repos/vllm-project/vllm/releases?per_page=20) · [安装包](https://pypi.org/pypi/vllm/json)

## DeepInfer

已关闭 PR 列表中最新更新时间为 12 月 18 日。仓库说明仅提供项目背景，提交与独立技术文章仍未查全，无法据此判断全项目动态。[已关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [仓库说明](https://api.github.com/repos/deepseek-ai/DeepInfer/readme)
