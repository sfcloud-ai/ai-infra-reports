# 硬件与算力平台：Groq 3 LPX 的量子纠错解码实验

## 机架规格和解码任务

NVIDIA 于北京时间 12 月 2 日 23:10 发布 Groq 3 LPX 的量子纠错技术正文。机架包含 256 个 Groq 3 LPU。厂商用静态编译调度解释可预测的执行延迟，技术正文关注如何根据反复采集的 syndrome 推断错误。文中的约 10 微秒是实时纠错的响应要求。[NVIDIA 实验正文](https://developer.nvidia.com/blog/run-low-latency-quantum-workloads-on-nvidia-groq-3-lpx/) · [官方文章索引](https://developer.nvidia.com/blog/)

## 三种计时口径

正文图 6 的每组比较采用同一个解码图。图注把前三组定义为每次解码的时间中位数，第四组是每次置信传播迭代的时间。另一个实验中，36 轮量子纠错所需的六个窗口程序可同驻一颗 LPU，任一窗口最慢的片上延迟为 5.81 微秒，条件为 SI1000 噪声、错误参数 p = 0.1%。窗口、解码和迭代的计时位置不同，不能合并计数。[图 6 图注与片上窗口实验](https://developer.nvidia.com/blog/run-low-latency-quantum-workloads-on-nvidia-groq-3-lpx/)

选型时要固定解码图、噪声与码型，分别核对片上、链路和控制系统的时延口径。现有数据只覆盖该文的量子纠错实验，尚无相同条件的 H100、H200、Pro5500 对比，也没有 LLM 首 token 延迟或多租户池化测量。
