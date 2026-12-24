# 硬件与算力平台：GLM-5.4 在八张 H200 上该用哪份权重？

在 H200 上复现 GLM-5.4，先检查镜像的实际摘要。同一个 `glm54` 标签曾只识别 MXFP8，12 月 24 日同名重发。应记录构建 `d523fb57c` 与镜像摘要，避免对着不同环境调参。

## 新配方改了什么

12 月 23 日 UTC 合入、昨日晨报已报道的 [#77221](https://github.com/vllm-project/vllm/pull/77221) 涵盖 Blackwell 和 MI350X、MI355X 的 MXFP8。12 月 24 日 UTC 合入的 [#77499](https://github.com/vllm-project/vllm/pull/77499)（`97a48ea`）只改一份 YAML，新增 8 张 H200、TP8 的配置。Hopper 默认采用 128×128 分块 FP8，MXFP8 也可走 Humming W8A16。Blackwell 可选 NVFP4。

## 同一负载下比较两套路径

作者在专用镜像上挂载 #77220 的两个文件，用 BF16 KV 和 `vllm bench serve`，随机输入、预热、忽略 EOS 并关闭前缀缓存。输入输出各 1K、并发 64 时，FP8 组合输出每秒 1386 个词元，MXFP8 加 Humming 为 1215 个，平均首词元时间分别为 1755 和 2016 毫秒。并发降至 1 时，每个输出词元耗时中位数分别为 17.0 和 17.6 毫秒。

FP8 组合同时用了 DeepGEMM 线性层与 Triton W8A8 MoE，无法拆出单个内核的贡献。稳定版表现、驱动和互联拓扑仍待核对。

## 冷启动要另计

每张 H200 的 141 GB HBM3e 和 4.8 TB/s 描述卡上显存。启动时要读约 757 GB 权重，还可能等待即时编译，配方将就绪超时从 600 调至 1800 秒。应分别测存储读取、逐卡峰值和实际拓扑上的 TP 集合通信。数据通路跨仓检索只看前五项，未取得本窗合格补充证据。尚不能推断 RDMA 表现，或外推至 H100、Pro5500（型号待核实）。

[配方差异](https://api.github.com/repos/vllm-project/vllm/pulls/77499/files?per_page=100) · [H200 规格](https://www.nvidia.com/en-us/data-center/h200/) · [FP8 权重元数据](https://huggingface.co/api/models/zai-org/GLM-5.4-FP8)
