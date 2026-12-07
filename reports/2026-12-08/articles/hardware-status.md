# 硬件与算力平台｜NVLink-C2C 的 HiCache 页行传输

SGLang #55753 于北京时间 12 月 8 日 00:33 合入。paged NVFP4 HiCache 页行传输在 C2C 采用 8 CTA，普通路径仍是 2，ROCm 为 32。编译时按 host 页表能力识别路径，不能仅依据 GPU SM 版本判定 C2C。[原 PR 与两组试验](https://github.com/sgl-project/sglang/pull/55753) · [路径选择补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55753/files?per_page=100)

作者在 GB300 四 GPU 同时加载、每卡 64K token 的 page-row H2D 微基准中，报告每卡约 78→173 GB/s。另一项 GB300 四卡、TP4、host-hit、并发 8 的服务对照中，每请求已有 64K-token 前缀。每臂两台服务器按 ABBA 顺序跑，表中取两次 TTFT p50 的平均。追加 128／512 个新 token 时分别从 188.5→170.5 ms 和 198.5→175.5 ms。追加 4K／16K 或设备命中时基本无变化。C2C 的页行传输是第一组指标，服务 TTFT 包含其他处理时间。B300 PCIe、其他卡及纯设备命中需要独立测量。[页行带宽与服务 TTFT 分表](https://github.com/sgl-project/sglang/pull/55753)

![GB300 NVLink-C2C 的作者对照。四卡同时做 64K token 页行 H2D，每卡约 78→173 GB/s。另组 TP4 host-hit、并发 8，每请求已有 64K-token 前缀，每臂两台按 ABBA。128／512 新 token 的两次 TTFT p50 平均 为 188.5→170.5／198.5→175.5 ms。](assets/gb300-c2c-hicache.png)
