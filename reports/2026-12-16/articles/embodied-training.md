# 具身训练｜LingBot-VLA 允许逐请求选择动作推理路径

12 月 14 日 22:33 UTC，SGLang 合入 #57952。LingBot-VLA-2.0 的 Base 和 RoboTwin 可按请求选择质量档位，默认 `lossless` 保留各自原路径。RoboTwin 每个动作 token 从 32 个路由专家中选 4 个，原 CUDA 路径仍计算全部投影。在 NVIDIA Ampere 或更新 GPU 上且分组内核可用时，显式选 `high` 后只计算入选的 4 个路由专家，共享专家仍照常计算。不满足硬件或内核条件时沿用原回退路径。[PR #57952](https://github.com/sgl-project/sglang/pull/57952) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/57952/files?per_page=100)

同批请求要按质量档和去噪步数分组，图缓存也要区分质量档。由于预测动作可能改变，可先回放相同观察，对比动作序列偏差，再分任务测闭环成功率和尾延迟。这项推理改动尚不能证明训练效果改善。

## 72 小时回看｜插接控制器与接触示范

**Auto-Insert**（12 月 14 日 12:19 UTC 提交，v1）用编程智能体合成控制器。论文的 Codex 仿真对照中，未见积木样本从 6/10 提高到 10/10，柔性连接器从 0/10 到 4/10。另在无腕部力矩传感器的 Dexmal Mint 机械臂上，花环堆叠和未固定 USB 插接的控制器合成分别用时 4.9 与 7.5 小时。实验需要人工拆件，这两个时长不能当作单件生产节拍。[提交记录](https://arxiv.org/abs/2612.22108) · [Auto-Insert 原文](https://arxiv.org/html/2612.22108v1)

**ImPress**（12 月 14 日 18:57 UTC 提交，v1）在 VR 示范中采集压力，用压力引导 MPPI 将操作重定向到机器人末端。八项任务、三种末端的重定向成功率为 72.4%，最强基线为 32.0%。另测未见布局时，行为克隆、接触强化学习和运动强化学习的策略成功率依次为 32.9%、55.7%、52.1%。这是浮动末端仿真，还需上臂验证可达性和接触安全。[提交记录](https://arxiv.org/abs/2612.22931) · [ImPress 原文](https://arxiv.org/html/2612.22931v1)

## 检索范围

24 小时定向查询返回零条，72 小时查询读取 43 条中的 30 条，cs.RO 列表读取 190 条中的 50 条。LeRobot 首页有顺序异常，第二页跨过主窗下界，可能仍有遗漏。[24 小时](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612142220+TO+202612152220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [72 小时](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612122220+TO+202612152220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [机器人目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot 一](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [LeRobot 二](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)
