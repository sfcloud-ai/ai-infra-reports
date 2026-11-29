# 硬件与算力平台：等 10 GiB KV 配额下，RDNA4 Octave 的容量与吞吐

vLLM #67844 于北京时间 11 月 29 日 11:26 合入。它给 RDNA4 的 gfx1200 和 gfx1201 增加 Octave KV 的原生 HIP 支持，分别覆盖 dense attention 和 Qwen sparse attention（QSA）路径。原始 GitHub files 响应没有返回 `decode.hip` 的补丁字段，本文对实现的判断限于其余取得的文件、文档与作者说明。[原 PR](https://github.com/vllm-project/vllm/pull/67844) · [取得的补丁](https://api.github.com/repos/vllm-project/vllm/pulls/67844/files?page=1&per_page=100)

## 相同 KV 配额下的服务对照

作者在 11 月 19 日的中间提交 `6ce68b5` 上测试 dense 服务，使用两张 Radeon AI PRO R9700、TP2、Qwen3.8-27B-FP8、BF16 activation 和 ROCm 10，每卡划出 10 GiB KV。五档各保留一次 sweep，使用相同的 decode warmup 和前缀设置。在这组对照里，三个 Octave 档的引擎报告 KV token 容量约为 segmented FP8 的 2.0 至 2.49 倍，总输出吞吐高约 3.3% 至 3.9%。容量变化和服务吞吐的计量单位不同，这里分别呈现。[五档对照](https://github.com/vllm-project/vllm/pull/67844)

![双 R9700、TP2、ROCm 10、每卡 10 GiB KV 条件下，三个 Octave 档相对 segmented FP8 的容量约为 2.0 至 2.49 倍，总输出吞吐高约 3.3% 至 3.9%](assets/rdna4-octave-comparison.png)

另一组固定前缀探针使用 16,384 个已缓存输入 token、2,048 个新输入 token、64 个输出 token。该组在部分设置下首 token 时延变长。容量和吞吐的数值限定在作者的 R9700 对照内，H100、H200、Pro5500 需要各自的兼容和性能证据。[固定前缀探针](https://github.com/vllm-project/vllm/pull/67844)
