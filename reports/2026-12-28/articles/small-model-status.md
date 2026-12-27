# 96 路视觉会话多出近 6 GiB 显存余量，延迟中位数也上升

## 别只按激活参数量估算显存

Qwen3.6-35B-A3B 的模型卡列出总参数 35B、激活 3B。高并发时，未命中的图片一起进入视觉塔，批次大小持续变化，预处理排队也会留住设备张量。SGLang #61148 默认把每个编码器秩单次处理的图块预算设为 40,960，还限制特征接收和 GPU 预处理并发。[FP8 模型卡](https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8/raw/c653bba46dfa06e9658dcc0b0dc87fe4685f14a2/README.md) · [PR #61148](https://github.com/sgl-project/sglang/pull/61148) · [代码改动](https://api.github.com/repos/sgl-project/sglang/pulls/61148/files?per_page=100)

作者在单张 RTX PRO 6000 Blackwell 96 GiB 上用 FP8 模型跑 96 路八轮 1080p 会话，采用 cuda_ipc、mem_frac 0.85、2 GiB 池。与 2bc4165345a 相比，NVML 峰值从 97,863.3 降至 91,785.3 MiB。多轮吞吐从 6.80 增至 6.93 请求/秒，但端到端延迟中位数上升。Base CI 显示通过。

![单张 RTX PRO 6000 Blackwell，Qwen3.6-35B-A3B FP8，96 并发、八轮 1080p。显存余量从 23.7 增至 6,101.7 MiB，端到端延迟中位数从 12,991 升至 13,647 毫秒。](assets/vision.png)

多模型共卡时还要逐个核算权重、KV、排队输入和临时峰值。要判断能否再装一个模型，应在同时突发请求下检查隔离、抢占和显存耗尽后的恢复。

## 8B 视觉塔只测一个阶段能省多少

#61739 减少插值临时张量，分块执行归一化和 MLP 并直接累加到残差。单张 GB300、TP1、Qwen3-VL-8B-Instruct、65,536 个图块时，与 d9461166 相比，第 0 块 MLP 残差阶段临时内存从 1,365.000 降至 129.875 MiB。该测量在缓存未命中时预热分配器并扣除返回张量，不能代表编码器或整机峰值。[PR #61739](https://github.com/sgl-project/sglang/pull/61739) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/61739/files?per_page=100)

作者另用 705da455 对照 d9461166，每版启动一次服务，各跑三轮、每轮八个串行请求，每次输入一张 3840×2176 合成图（32,640 个图块、8,183 个输入词元），贪心生成 32 个词元并忽略 EOS，轮间清空缓存。24 对生成序列一致，端到端延迟中位数降低 2.07%。Base CI 标为跳过。
