# 小模型｜Qwen4 在 SM120 上为草稿模型单独压缩输出头

SGLang #58047 于 12 月 14 日（UTC）合入 **qwen4 分支**。性能和 GSM8K 测试均使用 Qwen4-35B-A3B-FP8 检查点，BF16 指目标模型的输出头。单张 RTX PRO 6000（SM120）上的 NEXTN 每轮走三步草稿、提出四个 token。每一步都读约 1.02 GB 的 BF16 输出头，改用单独的 NVFP4 副本后约读 0.29 GB。目标模型仍用自己的 BF16 输出头验证。[PR #58047](https://github.com/sgl-project/sglang/pull/58047) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/58047/files?per_page=100)

官方模型卡列出 35B 参数、每次激活 3B，另列 20B n-gram 嵌入与 2B MTP。估算驻留显存时应计入额外模块和草稿副本。草稿头变小节省的是反复读取的字节，原目标头仍然驻留。[Qwen4 官方模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/c93e56b88723044caa5fb44d752795e41f7a0cc8/README.md)

## 长提示下每步省了多少

作者在 LongBench-v2 上用 120K 输入、2K 输出，贪心解码、并发 1。每组在两张不同的 GPU 上分别启动独立单卡服务，每台跑 8 条提示，取两次运行的均值。对照 qwen4 分支，输出从 187.6 增至 203.2 token/s，流式响应相邻数据块的间隔中位数从 9.59 降至 8.27 毫秒（每块对应一步解码），每步产出从 3.22 到 3.25 token。GSM8K 全部 1,319 题也由每组两台独立单卡服务做贪心评估，两次运行均值分别为 97.46% 和 97.35%。不能据此保证逐题输出相同。

该路径要求 SM120 上的 Qwen、关闭确定性推理，并使用符合条件的 BF16 输出头。LoRA 包装的头保持原样。更新在线权重后要从当前目标头刷新副本，复测时可设 `SGLANG_DISABLE_SM120_DRAFT_LM_HEAD_NVFP4=1` 做对照。
