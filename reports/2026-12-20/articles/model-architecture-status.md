# GLM 解码扩至八路并行，SparseMLA 补齐分区标记

## GLM 的单请求生成

vLLM #69443 把 GLM-5.3-Flash 专用解码扩到 Blackwell TP8。作者用随机输入 2 个词元、输出 1,024 个词元，并发 1，32 个请求，预热 4 个，MTP 每次提出 5 个草稿词元。相对 main，输出吞吐从 624.33 增至 825.45 tok/s，平均每输出词元耗时从 1.58 降至 1.19 ms。[PR #69443](https://github.com/vllm-project/vllm/pull/69443) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/69443/files?per_page=100)

[官方模型卡](https://huggingface.co/zai-org/GLM-5.3-Flash/raw/46a050bec13002ad29ee795c16e61cf4fa3c4a9c/README.md)列出总参数 320B、激活 18B。按实际分片、精度和专家驻留量计算容量，还要为投机状态和计算图留空间。测试命令以变量指定模型，无法锁定具体卡型、权重修订和精度。这组短输入数据也不回答长提示或并发排队问题。[SGLang 的另一组测试](/ai-infra-reports/2026-12-20/inference-engines/)采用了不同的参数标注。

## SparseMLA 如何避免写入 NaN

预填充上下文并行度大于 1 时，若后端收不到分区标记，就可能跳过跨分区聚合，把 NaN 写入 KV。#75409 补传该标记，并按锯齿拆分后的本地请求数准备上下文长度缓冲区。核验时要逐项比对本地行数、全局槽位与缓冲长度。四张 H20 的端到端验证来自基于 #75250 的早期修复，不能视作最终合入版本的性能测试。[PR #75409](https://github.com/vllm-project/vllm/pull/75409) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/75409/files?per_page=100)

## 模型目录和公告分开核对

三家模型目录所见最近修改均早于主窗。QwenLM、deepseek-ai、zai-org 各查 62、47、53 个项目，窗内推送只见 qwen-code-docs 和 3FS。GLM、Qwen 官网及备用入口、DeepSeek 新闻读取中断，基础设施索引也不能补齐公告。以上两项只计代码合入。

[GLM 目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [基础设施索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme) · [QwenLM 项目](https://api.github.com/orgs/QwenLM/repos?direction=desc&per_page=100&sort=pushed&type=public) · [DeepSeek 项目](https://api.github.com/orgs/deepseek-ai/repos?direction=desc&per_page=100&sort=pushed&type=public) · [智谱项目](https://api.github.com/orgs/zai-org/repos?direction=desc&per_page=100&sort=pushed&type=public)
