# 推理引擎每日变动：四项主窗合入与三项开放提案

## vLLM

MoRI WRITE 支持将 MLA KV 写到实际持有对应 token 的解码 DCP rank。RDNA4 的原生 HIP Octave KV 与 MiniCPM5 推理适配分别见硬件和小模型页。三项各保留自己的测试条件。[MoRI](https://github.com/vllm-project/vllm/pull/64722) · [RDNA4](https://github.com/vllm-project/vllm/pull/67844) · [MiniCPM5](https://github.com/vllm-project/vllm/pull/69127)

## SGLang

本期合入 pi0.5 前缀末层只写复用的 K/V。作者对照了动作位级一致性和单机器人服务时延，细节见具身页。[pi0.5 合入](https://github.com/sgl-project/sglang/pull/53795)

## DeepInfer

官方已关闭 PR 首屏返回 31 条，未见主窗合入。open-infra README 提供历史基础设施索引，缺少可归入本窗的独立文章原文。其他分支、发行版本和线上表现各需对应证据。[官方已关闭 PR](https://api.github.com/repos/deepseek-ai/DeepInfer/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [历史索引](https://api.github.com/repos/deepseek-ai/open-infra-index/readme)

## 仍开放的三个提案

| 提案 | 当前证据与范围 |
| --- | --- |
| SGLang #53947，扩大 QSA 的 pending ring | 提案把 ring 调到 `max(16, 4 × ratio)`，保留原压缩分组。当前提交只报告 CPU 回归，GPU 和 megakernel 尚未验证。[PR](https://github.com/sgl-project/sglang/pull/53947) · [改动](https://api.github.com/repos/sgl-project/sglang/pulls/53947/files?page=1&per_page=100) |
| vLLM #70676，校验 NIXL 的模型 revision | 提案把 revision 与 code_revision 加入主模型 KV 握手兼容哈希。单测覆盖同形状但版本不同的情况。[PR](https://github.com/vllm-project/vllm/pull/70676) · [改动](https://api.github.com/repos/vllm-project/vllm/pulls/70676/files?page=1&per_page=100) |
| vLLM #70667，复用同类 decoder layer 的编译区域 | 选项默认关闭。作者在 Qwen3-4B、单张 H200、关闭编译缓存的冷启动对照中报告 Dynamo 8.06 → 4.00 秒、torch.compile 20.16 → 15.96 秒。稳态推理 P50 为 0.5527 → 0.5540 秒。[PR](https://github.com/vllm-project/vllm/pull/70667) · [改动](https://api.github.com/repos/vllm-project/vllm/pulls/70667/files?page=1&per_page=100) |

#51009 中的 B200 测量在 SGLang 0.5.23 上使用另一份树外补丁，是 #53947 的问题背景。#53947 当前提交的证据仍是 CPU 回归。三个开放提案均按当期留存的状态跟踪。[历史 issue 与实验条件](https://github.com/sgl-project/sglang/issues/51009)

## 本期分页与文章缺口

vLLM 已关闭 PR 查一页，去重 100 条。SGLang 查两页，去重 200 条。两家已查范围均越过 24 小时下界，尚未到 72 小时下界，commits 与 releases 也未查全。[vLLM 列表](https://api.github.com/repos/vllm-project/vllm/pulls?direction=desc&page=1&per_page=100&sort=updated&state=closed) · [SGLang 第二页](https://api.github.com/repositories/740303686/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

vLLM 官方归档可见 11 月 24 日的 ERNIE 和 vLLM-GR，LMSYS 目录有 11 月 27 日 Intel 条目。本期未取到这些文章的原文和带时区的发表时刻。SGLang 官方博客已读。三家模型文章入口失败的范围见架构页。[vLLM 归档](https://vllm.ai/blog/archive) · [LMSYS 目录](https://www.lmsys.org/blog/) · [SGLang 官方博客](https://www.sglang.io/blog)
