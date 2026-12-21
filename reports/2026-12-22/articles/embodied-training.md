# LeRobot 读取 Lance 数据，三处改动分别解决什么问题？

## 训练子进程少复制什么

启动多个数据加载进程时，逐个复制视频位置数组会放大内存开销。LeRobot #5356 改从内存映射的 Arrow 元数据按需查位置。作者在本地 AgiBot 镜像、八路相机配置下，数据集对象的序列化体积从 32.76 降到 3.38 MiB。单独测量八个样本一批的查表，额外耗时约 1.09 毫秒。Python 导入和其他状态仍影响启动时间，序列化体积降幅不能直接当作总体内存降幅。[PR #5356](https://github.com/huggingface/lerobot/pull/5356) · [合入补丁](https://api.github.com/repos/huggingface/lerobot/pulls/5356/files?per_page=100)

## 同一路径可能已经换了数据

对象存储上的 meta.lance 可以在原路径提交新版本。#5441 把表版本纳入本地元数据缓存键，避免读者继续沿用旧的统计量。要复现实验，仍需记录训练时实际使用的数据版本。[PR #5441](https://github.com/huggingface/lerobot/pull/5441) · [合入补丁](https://api.github.com/repos/huggingface/lerobot/pulls/5441/files?per_page=100)

## RGB 视频解码器可以回退

#5440 让 Lance 读取器遵循 video_backend 选择。只有 video_backend=None 时，自动选择逻辑才会在 TorchCodec 无法加载时改用 PyAV。显式指定 TorchCodec 而无法加载时仍报错。排查视频读取失败时，先检查解码库和 FFmpeg 依赖，再用同一片段比对解码帧。改动限 RGB 路径，未证明训练吞吐或机械臂任务成功率提高。[PR #5440](https://github.com/huggingface/lerobot/pull/5440) · [合入补丁](https://api.github.com/repos/huggingface/lerobot/pulls/5440/files?per_page=100)

## 168 小时回看 · 接触力与失败样本

12 月 18 日 14:35:29 UTC 首投的 FAKP 以视觉关键点表示钳子和镊子，用交叉注意力融合触觉信号，再用预测的传递力引导动作。[提交时间](https://arxiv.org/abs/2612.30865) · [FAKP 正文](https://arxiv.org/html/2612.30865v1)

同日 09:23:40 UTC 首投的 CALM 研究末段失败。许多失败轨迹在接触前与成功轨迹接近，作者利用整条轨迹的成败标签提取纠偏信号。评估装配适用性仍需在具体工位核验公差、工具磨损和连续操作。[提交记录](https://arxiv.org/abs/2612.30370) · [CALM 正文](https://arxiv.org/html/2612.30370v1)

[24 小时定向查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612202220+TO+202612212220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612182220+TO+202612212220%5D&sortBy=submittedDate&sortOrder=descending&start=0)均返回零篇。[cs.RO 目录](https://arxiv.org/list/cs.RO/recent)只读 93 条中的前 50 条作导航。LeRobot [第一页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)中首页有乱序，仍可能漏项。
