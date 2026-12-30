# 硬件与算力平台：四张 B200 缩短词间隔，首词为何还要单测？

流式回答读起来更连贯，用户等到第一个字的时间却没有同步缩短。四张 B200 上，单并发平均词间隔从 5.81 降至 3.94 毫秒，平均首词延迟从 111 变为 113 毫秒。每档并发只跑了一次，2 毫秒的差距还不足以判定首词回退。

## 哪个开关起作用

vLLM 于 12 月 30 日 10:41 UTC 合入 [#76573](https://api.github.com/repos/vllm-project/vllm/pulls/76573)（997b5020）。[启动检查](https://api.github.com/repos/vllm-project/vllm/pulls/76573/files?per_page=100) 允许 SM100 使用可选的 latency_specialized 解码后端，默认仍为 auto。对照组是 nightly 4e761c0c 的默认配置，实验组加补丁并选择专用后端。这里比较的是两套解码配置，无法将收益归给单个算子。

实验使用 [DeepSeek-V4.1-Flash-1214](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/main/config.json)，TP4、FP8 KV，DSpark 每次推测 5 个词元，输入 8k、输出 1k。驱动为 580.178.04，PyTorch 2.14.0+cu132，FlashInfer 0.7.7。并发升至 64 时，输出吞吐从每秒 6055 增到 6400 个词元。

## 采购和调度还缺哪些数据

同负载重复测首词与词间 P99，把排队、预填充和解码分开计时，再改变输入长度和并发。这里没有 GB200、[H100](https://www.nvidia.com/en-us/data-center/h100/) 或 [H200](https://www.nvidia.com/en-us/data-center/h200/) 的同条件对照。Pro5500（型号待核实）需先核对设备与驱动。跨机部署还应单测 RDMA 通信和权重读取，四卡解码结果无法回答冷启动与跨机扩容成本。
