# 具身训练｜Jetson 运行策略，RTX 工作站模拟工厂

## 工厂场景在哪里运行

NVIDIA 的参考项目把 GR00T 示教与微调放在独立训练环境中。Jetson AGX Thor 承担控制、感知和策略推理，RTX 工作站运行 Isaac Sim。两台 Franka 分拣、移动机器人转运的场景发生在模拟工厂。感知使用 Nemotron Nano 12B v2 VL NVFP4，对话服务可以部署在远端。[NVIDIA 项目指南](https://developer.nvidia.com/blog/build-your-next-ai-project-using-open-models-on-nvidia-jetson/) · [技术文章目录](https://developer.nvidia.com/blog/)

复现实验时应同时固定边缘端和仿真端的提交、策略检查点摘要，再逐次比对任务日志和仿真状态。这样才能区分策略错误和环境不同步。该项目没有给出真实产线成功率或安全认证。

## 72 小时回看｜两项实机实验

**CHIMERA** 在人形机器人家具装配上按每任务、每方法 30 次实机试验报告结果。完整装配成功率为 80%，π0.5 基线为 0%。论文另列 RTX 5090 上的压缩与内核实验，不能把单次推理时间当作整套装配节拍。[CHIMERA 提交记录](https://arxiv.org/abs/2612.24612) · [论文 v1](https://arxiv.org/html/2612.24612v1)

**ExTra** 从关节运动和电机出力估算外力矩，再用残差补偿接触偏移。四项真实接触任务中，每个任务与方法组合试验 20 次。作者报告 π0.5 的平均成功率从 40% 提高到 85%。任务与装配实验不同，两组百分比不能直接排名，也不能推算制造良率。[ExTra 提交记录](https://arxiv.org/abs/2612.24864) · [论文 v1](https://arxiv.org/html/2612.24864v1)

两篇 v1 均在北京时间 12 月 16 日 06:20 主窗起点之前提交。定向检索 24 小时返回零条，72 小时取到 65 条中的 30 条，cs.RO 取到 110 条中的 50 条。LeRobot 读至第二页，仍有目录未查全。[定向主窗](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612152220+TO+202612162220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [回看查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612132220+TO+202612162220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [机器人目录](https://arxiv.org/list/cs.RO/recent) · [LeRobot 首页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)
