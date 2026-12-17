# 硬件｜Rubin 上 W4A4 单层耗时下降，整模收益取决于负载

## 同一层，路由越偏斜，优势越小

SGLang 为 Vera Rubin 的 SM107 增加 FlashInfer W4A4 MegaMoE 路径。使用 DeepSeek-V4.1-Flash 时，需要同时选用 flashinfer_megamoe 后端和 W4A4 MXFP4 开关。另一个变化是 DP 注意力下的有界重放，解码器后段只处理各请求本次扩展末尾的滑动窗口。[PR #51629](https://github.com/sgl-project/sglang/pull/51629) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/51629/files?per_page=100)

作者用 DEP2 预填充，按 CUDA 图中较慢 rank 的中位时间比较。高斯路由下，每 rank 分别处理 8,192、16,384 和 32,768 个词元时，FlashInfer 比 DeepGEMM 的逐层耗时低 17%、19% 和 23.5%。32K 偏斜路由另用 FlashInfer #9426 的实现，幂律指数为 0.8 和 1.2 时降幅分别为 13.5% 和 8.7%。

## 换成整模和集群，分母也要换

在聚合式 DEP2 服务中，作者用 512 条 16K 代码提示，并发 64，交换两组 GPU 的位置。每次冷态 32K 预填充迭代的中位耗时，按两种放置取几何平均后下降 2.0%。逐层计时没有覆盖整模其他工作。

另一次 44 卡 Rubin 测试使用六组 DEP2 预填充与 DEP32 解码，约 96% 前缀命中，平均输入约 141K，11,000 个并发会话，FlashInfer 使用扁平路由推送，DeepGEMM 使用本地调优配置，每组只跑一轮一小时。作者报告每张预填充卡每秒处理的未命中词元增加 4%。评估扩容时还需按自身命中率和路由分布重放，不能按单层节省的比例削减卡数。
