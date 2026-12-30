# 制造业具身智能训练：SO-100 抓放视频，取四帧为何要转换整段？

抓放策略可能需要一秒内几个相隔较远的观测。读取器从关键帧开始解码时，原先沿途每帧都转成张量，最后只交出少数几帧。LeRobot 在 12 月 30 日 17:19 UTC 提出的 [#5944](https://api.github.com/repos/huggingface/lerobot/pulls/5944) 仍在审，分支头为 8a6a54c6。

## 先比时间，再转换像素

[补丁](https://api.github.com/repos/huggingface/lerobot/pulls/5944/files?per_page=100) 保留 PyAV 解码、全部时间戳和最近邻选帧，用二分查找判断当前帧是否落在任一请求的容差内。只有可能被选中的帧才转换 RGB 或深度数据。这样，重复请求和乱序请求仍可按原规则选帧。

[SO-100 抓放数据](https://huggingface.co/datasets/lerobot/svla_so100_pickplace/raw/728583b5eaf9e739a7f119e2def466fa1d552402/README.md) 的 [v3.0 记录](https://huggingface.co/datasets/lerobot/svla_so100_pickplace/raw/728583b5eaf9e739a7f119e2def466fa1d552402/meta/info.json) 包含 50 回合、19,631 帧、双相机、30 Hz 和 6 维动作。本次只测一个顶视文件。macOS arm64、PyAV 15.1.0、Torch 单线程，取 24 个位置，每处三遍。按 30、0、12、30 帧偏移取样，容差 1 毫秒，含哈希计算的耗时中位数从父版 bba596a450 的 489 毫秒降至 384 毫秒，输出哈希一致。

## 训练队列能否受益

连续八帧的对照只报告周期数，密集取样还要付出查找成本。下一步应同步核对腕视、顶视与夹爪动作，专测容差边缘和重复帧，再记录训练队列等待与每步耗时。进入工位前仍需实测抓放成功率，单路读取无法说明控制效果。
