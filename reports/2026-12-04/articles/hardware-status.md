# 硬件与算力平台：CUDA Tile/SIMT 预览与 gfx950 的 KV 写入

## CUDA 13.5 预览同一 kernel 互操作

NVIDIA 于北京时间 12 月 4 日 02:00 发布 CUDA 13.5 Tile/SIMT 互操作的技术预览。编译器通过库的 `tilelib` 描述把受支持的 SIMT 设备函数接入 Tile kernel，衔接线程、布局、共享内存和同步。原本需要拆成多个 kernel 时，融合可减少经全局内存交接的中间数据。[厂商技术正文](https://developer.nvidia.com/blog/combine-tile-code-and-simt-library-calls-in-one-kernel-with-nvidia-cuda-tile/) · [官方技术博客入口](https://developer.nvidia.com/blog/)

原文给出 Tile Python/C++ 调用演示，并在 VR200 NVL72 的分布式 3D FFT 样例中用 cuFFTDx 计算、NVSHMEM tile API 通信。预览依赖可用的库、形状及目标 GPU。本文没有核到现有推理引擎使用该预览后的服务结果。[库条件与 FFT 样例](https://developer.nvidia.com/blog/combine-tile-code-and-simt-library-calls-in-one-kernel-with-nvidia-cuda-tile/)

## MI355X 上的量化 KV 写入

vLLM #70540 于北京时间 12 月 4 日 03:50 合入。gfx950 将每 token/KV head 一程序的 INT4、INT8、FP8 写内核从四个 wave 改为一个 64-lane wave。gfx942、RDNA、XPU、CUDA 沿用对应路径。作者在单 MI355X、16,384 tokens、8 个 KV head、head dim 32–256 的写内核试验中报告约 2.7–3.9 倍。head dim 64 的 INT4 内核时间从 226.1 降到 58.7 微秒。[原 PR 与测量表](https://github.com/vllm-project/vllm/pull/70540) · [量化写内核补丁](https://api.github.com/repos/vllm-project/vllm/pulls/70540/files?per_page=100)

作者的真实模型端到端变化处于 A/A 波动量级。部分少程序数与大 BF16 源缓存条件下无改善，原文列出 signaling NaN 的逐字节等价例外。比较平台仍需固定 KV 类型、形状、后端和负载。现有材料没有 H100、H200 或 Pro5500 同条件的服务对照。[A/A 对照、等价例外及端到端条件](https://github.com/vllm-project/vllm/pull/70540)
