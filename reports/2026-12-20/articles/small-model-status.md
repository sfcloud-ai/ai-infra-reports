# Qwen4 在 R9700 上少扫了哪些索引？

## 从每段末尾找有效区间

vLLM #73048 在 AMD 路径按段查找最后一个有效索引，跳过后面的填充。中间仍可能有无效位置，因而保留空洞掩码。复测时应分别构造长尾填充和中间空洞，先核对输出，再看首字延迟。[PR #73048](https://github.com/vllm-project/vllm/pull/73048) · [合入补丁](https://api.github.com/repos/vllm-project/vllm/pulls/73048/files?per_page=100)

## 首字延迟测在扫描位置调整之前

作者用单张 R9700、TP1、Qwen4-35B-A3B 的 AutoRound W4A16 量化版、FP8 KV 和一个 MTP 草稿词元。约 1,780 个词元的新提示没有前缀命中，单请求每档测 3 至 6 次。

|当时的代码组合|首字延迟中位数|
|---|---:|
|main|572 ms|
|#73048 早期版|446 ms|
|早期版叠加 #72068|322 ms|

322 ms 包含另一项改动。以上数据早于扫描位置调整，没有最终合入版、RDNA4 多路张量并行或 Octave 的同条件结果，也没有质量提升证据。

## 激活量不能代替驻留量

[Qwen4 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md) · [FP8 模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8/raw/96ea0a8503cae69ab63ba4710bce595e50d2998e/README.md)列出 35B 参数、每次激活 3B，另列 20B n-gram 嵌入和 2B MTP。按小规模激活量选卡时仍要核实实际量化文件、嵌入表放置、草稿权重和 KV 余量。测试所用量化版与官方卡片的精度口径需分开。
