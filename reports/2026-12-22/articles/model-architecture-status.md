# HiSparse 把 QSA 的热数据交给统一块表

## 解码内核原先要认两种输入

常规分页缓存向内核提供块索引、位置和块表。此前启用 HiSparse 后，QSA 解码传入已解析的物理行和每行有效数量。没有专门适配这一布局的内核就无法直接使用，作者举例，B200 上会回退到 Triton split-K。[PR #74770](https://github.com/vllm-project/vllm/pull/74770) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/74770/files?per_page=100)

## 选择完整组，尾组放在最后

QSA 选择的是整组词元。#74770 把每个选中的压缩组作为一个驻留单元，尚未填满的尾组也单独保留。每个解码行重新编号，块表把虚拟编号映射到热数据，尾组排在最后。位置也相应重排，让内核的因果掩码和有效长度判断仍覆盖原来选中的词元。

核验时可把整组和半满尾组放进同一批，逐行比对重映射前后的有效位置，特别检查读整块的内核是否会读到尚未写入的位置。此变更限 Qwen4Exp 的 QSA 解码，统一输入并不能保证各后端等速。

## 代码合入与模型公告

[GLM-5.3-Flash](https://huggingface.co/zai-org/GLM-5.3-Flash/raw/46a050bec13002ad29ee795c16e61cf4fa3c4a9c/README.md) · [DeepSeek 模型卡](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/1589ebaad349c28fa53ee02584ff0b48c1728522/README.md) · [Qwen4 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md)用于核对模型背景。GLM 卡片列总参数 320B、激活 18B，属于按总参数划分的 200–500B 档。DeepSeek 名称中的 1214 不能单独证明发布时间。Qwen、智谱及 DeepSeek 的部分公告或备用入口中断，[Qwen 组织](https://api.github.com/orgs/QwenLM/repos?direction=desc&per_page=100&sort=pushed&type=public) · [智谱组织](https://api.github.com/orgs/zai-org/repos?direction=desc&per_page=100&sort=pushed&type=public) · [DeepSeek 组织](https://api.github.com/orgs/deepseek-ai/repos?direction=desc&per_page=100&sort=pushed&type=public)的推送记录也不能代替官方首发时间。
