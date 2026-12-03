# 制造业具身智能训练：Alpamayo 仿真后训练与 OMX 目标限位

## Alpamayo 2 Edge 后训练在仿真中核验

NVIDIA 于北京时间 12 月 3 日 23:00 公开后训练与闭环评估方法。人形导航示范用于微调轨迹预测。配对评估保持初始条件、回合、SONIC 全身控制器和 MuJoCo 设置一致，通过闭环目标完成判断任务表现。另一个矿区驾驶流程用 Isaac Sim 生成约 60 个带参考轨迹的仿真场景。人形导航与矿区驾驶各有任务和数据条件。[NVIDIA 训练与仿真方法](https://developer.nvidia.com/blog/enable-reasoning-based-robotic-navigation-with-nvidia-alpamayo/)

## OMX 下发动作先裁剪目标

LeRobot #5606 于北京时间 12 月 4 日 01:35 合入。它在 `send_action` 中先按已配置关节的机械范围裁剪目标，再计算相对位移上限。默认关闭，未列关节维持原行为。工厂校准与归一化动作尺度保持原状。现有记录器先保存 leader 命令再下发，所以数据集仍可能保存未裁剪目标。[原 PR 与记录器说明](https://github.com/huggingface/lerobot/pull/5606) · [配置、发送路径与 CPU mock](https://api.github.com/repos/huggingface/lerobot/pulls/5606/files?per_page=100)

CPU 总线 mock 验证边界、裁剪顺序及错误配置。Alpamayo 的后训练效果有指定设置下的闭环仿真对照。OMX 的受控验证覆盖 CPU mock 下的裁剪与顺序，原 PR 另交代了数据记录边界。本期缺受控真机过载率和工厂产线收益的对照。arXiv Atom 查询返回 429，论文窗口未核完。[返回 429 的论文查询入口](https://export.arxiv.org/api/query?max_results=20&search_query=cat%3Acs.RO+AND+%28all%3A%22robot+learning%22+OR+all%3A%22robot+policy%22%29+AND+submittedDate%3A%5B202612022220+TO+202612032220%5D&sortBy=submittedDate&sortOrder=descending&start=0)
