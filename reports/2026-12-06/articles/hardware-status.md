# 硬件与算力平台｜RDNA3 长批次 W4A16 走 WMMA

## 长批次才走新路径

vLLM #72089 于北京时间 12 月 6 日 04:09 合入。在 gfx1100 的专家 GEMM 路径，批次至少 256 token、FP16 激活、SiLU 且量化组大小为 32 时可选 WMMA，其余继续走 fdot2。WMMA 以专家内 32-token tile 处理，两路缓冲将激活和反量化权重放进 LDS，以减少长批次反复解码权重的成本。[原 PR、分支与作者测试](https://github.com/vllm-project/vllm/pull/72089) · [阈值、算子和测试补丁](https://api.github.com/repos/vllm-project/vllm/pulls/72089/files?per_page=100)

作者在测试分支 95ac0da84a 用 4× RX 7900 XTX、TP4、Qwen3.5-35B-A3B AWQ W4 g32、FP16，关闭前缀缓存并将最大 batched token 设为 8192。基线是同构建通过抬高阈值关闭 WMMA，两边都用 `Rdna3WNA16Experts`。不同 prompt 各跑五次取 TTFT 中位数。[同构建试验配置与原表](https://github.com/vllm-project/vllm/pull/72089)

| Prompt | TTFT 中位数，fdot2 → WMMA | 作者列示的 prefill 吞吐 |
| --- | --- | --- |
| 约 1.9K token | 283 → 232 ms | 6.6K → 8.1K token/s |
| 约 7.5K token | 956 → 774 ms | 7.9K → 9.7K token/s |

![vLLM #72089 作者测试分支 95ac0da84a，同构建关闭或开启 WMMA。四张 RX 7900 XTX、TP4、AWQ W4 g32，前缀缓存关闭。约 1.9K 与 7.5K token 的 TTFT 五次中位数分别为 283 到 232 ms、956 到 774 ms。](assets/rdna3-prefill-ttft.png)

合入 head 与测试分支分开记录。独立内核计时、这里的整模首 token 时延、实际服务的持续吞吐是不同指标。短批次、decode、其他精度和 GPU 的表现须用自己的负载复核。[内核对照和整模对照](https://github.com/vllm-project/vllm/pull/72089)
