# 硬件与算力平台｜节点健康检查与 B200 MoE 配置

## 节点接任务前的健康判断

NVIDIA 文章于北京时间 12 月 9 日 02:23 发布。它演示把 GPU／CPU 状态、NVLink、journal 的 Xid 以及 mlx5 RDMA 链路事件汇总到 NodeVerdict，保留严重度、跳过项和上下文。示例基于当时未发布的 main 快照 0ed4778。适用检查依赖采集工具及 DCGM／hostengine 等环境；跳过项不计入 overall severity，退出码 0 仍须核对必查项是否实际运行并通过。适合在节点接任务前或维修后按部署要求逐项确认。来源给出节点诊断路径，吞吐、时延和成本仍需独立测量。[厂商节点诊断原文](https://developer.nvidia.com/blog/evaluating-gpu-node-health-in-ai-factories-with-nvidia-health-validation/) · [官方技术博客索引](https://developer.nvidia.com/blog/)

## B200 的 Triton FP8 MoE 配置

SGLang #54069 于北京时间 12 月 8 日 16:38 合入。Triton 3.8 的 FP8 block-quantized MoE 为五种专家形状分别补 up／down 配置，细化 25 档 M，覆盖 DeepSeek 与 Qwen3 MoE 的指定形状。权重布局保持原样，下投影 TMA 路径需要额外激活 workspace。[原 PR、配置与内存边界](https://github.com/sgl-project/sglang/pull/54069) · [同 head 的配置补丁](https://api.github.com/repos/sgl-project/sglang/pulls/54069/files?per_page=100)

作者在单 B200、Triton 3.8.0、CUDA graph 下测一次 `fused_moe`，每次冷 L2，取 20 次中位数。DeepSeek-V3/R1 TP4 unfused 的单 rank 形状与静态 fallback 对比，uniform／Zipf 路由的几何平均加速分别是 1.443× 和 1.375×。这里的 TP4 是受测形状口径，测量范围是一次算子调用。整模型、多卡通信与服务 SLO 要在完整部署再测。[B200 测量口径与原始对照表](https://github.com/sgl-project/sglang/pull/54069)

![单 B200、Triton 3.8.0，CUDA graph 的 fused_moe 冷 L2 对照。DeepSeek-V3/R1 TP4 unfused 的单 rank 形状相对静态 fallback，uniform 和 Zipf 路由的几何平均加速分别 1.443 倍和 1.375 倍。](assets/b200-fp8-moe.png)
