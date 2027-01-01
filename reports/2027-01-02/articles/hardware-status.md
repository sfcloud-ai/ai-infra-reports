# MI455X 启动 DeepSeek-V4.1-Flash，缺的是哪两条内核路径？

## 模型还没开始生成，就遇到两处不兼容

在四张 MI455X 上按 TP4 启动时，原块 FP8 路径调用了 gfx1250 没有的 ue8m0 分组量化内核。另一处缺口在 FP4 索引器，已有 FlyDSL 实现面向 gfx950 和 gfx942。SGLang #63442 在 gfx1250 保留普通 FP32 缩放，预填充和解码的索引打分改用 AITER OPUS MXFP4 内核。[PR #63442](https://github.com/sgl-project/sglang/pull/63442) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/63442/files?per_page=100)

两个写入端按内核读取的顺序保存索引键。每个槽位的数据和缩放分别按宽度 64 和 4 排列，所需字节数不变。另有一处改动让 HIP 稀疏注意力内核按 BF16 读取旋转位置编码值，作者只在 gfx1250 上运行了测试，不能据此判定其他 HIP 平台通过。

## 真实接受与模拟接受分开看

作者在提交 77fc09be50 上关闭 monokernel，按真实接受结果运行 1,319 道 GSM8K，16 路并行，得分 0.898，无效答案为零，未报告 GPU 故障。邻近的 58 个测试文件中 808 项通过、20 项失败，主线出现相同的 20 项失败。

速度表仍用该提交和四卡 TP4，DSpark 块长 5，模拟接受长度 3.51，输出 1,500 个词元。并发 16 时三轮总吞吐中位数为 2,952 词元/秒。原主线无法启动，缺少同条件速度基线，各项改动的贡献也未单独测量。

作者另报较晚的 3ed9b0d01f，仍关闭 monokernel，GSM8K 得分为 0.908。模拟接受的测速中，并发 16 时总吞吐为 2,950 词元/秒，两次服务启动各跑三轮取均值。以上对照均未计入另合两项改动后开启 monokernel 的结果。

四类跨仓检索各取两页，160 行涉及 147 个仓库，20 行推送时间在窗外，均有后续页。[计算第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-31T22%3A20%3A00Z..2027-01-01T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-31T22%3A20%3A00Z..2027-01-01T22%3A20%3A00Z&sort=updated) · [数据通路第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-31T22%3A20%3A00Z..2027-01-01T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-31T22%3A20%3A00Z..2027-01-01T22%3A20%3A00Z&sort=updated)
