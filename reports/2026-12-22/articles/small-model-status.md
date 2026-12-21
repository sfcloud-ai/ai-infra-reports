# Qwen4 每次激活 3B，部署时该按多少权重留空间？

## 先分清四个数字

[Qwen4-35B-A3B 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [FP8 版本模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8/raw/96ea0a8503cae69ab63ba4710bce595e50d2998e/README.md)列出 35B 参数、每次激活 3B，另列 20B 的 n-gram 嵌入和 2B 的 MTP。按总参数分档时，35B 落在 30–80B 档。只看 3B 会漏掉未参与本次计算但仍在设备上的专家权重。

## 先量驻留，再比较成本

用同一组提示分别加载两个版本，记录各卡实际驻留的权重、嵌入表放置和预测头是否启用。扣除这些占用以及计算图和临时工作区，剩下的空间才能分配给 KV。固定上下文长度与并发后，再比较任务正确率、首字尾延迟和每千个合格输出词元的成本。现有卡片不足以给出同任务质量与成本排名。

## 本期核查范围

[Qwen 目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified)各检查一页，均越过主窗下界。目录修改时间不能确定模型首发。ModelScope 所需的 PUT 未在本次 GET 范围内，社交渠道未核查，部分公告及备用入口读取中断。这里记录核查范围，不据此断言没有发布。
