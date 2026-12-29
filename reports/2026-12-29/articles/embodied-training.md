# 制造业具身智能训练：双臂插接示教要核对哪两张表？

双臂插接示教合批时，即使动作张量形状完全一致，也可能把夹爪开合当成增量，或者用错反归一化统计量。LeRobot 在 12 月 28 日合入两项改动，分别帮助检查动作的列和样本的行。

## 先对列，确认夹爪用绝对值

[LeRobot #5814](https://api.github.com/repos/huggingface/lerobot/pulls/5814)（28f77e99）修复分组名称在切片时触发的 KeyError。[离线统计程序](https://api.github.com/repos/huggingface/lerobot/pulls/5814/files?per_page=100)现在和策略构建共用展开规则，先把 motors 下的动作名展开成有序列表，再按 relative_exclude_joints 排除需要保留绝对值的关节。

CPU 回归得到了预期均值。另一项验证在 aloha_sim_insertion_human 上跑通命令，14 维动作中的两个夹爪保留绝对值。两项验证分别检查统计计算和示教数据处理，均未测量实机插接成功率。

## 再对行，确认零值代表什么角度

[LeRobot #5834](https://api.github.com/repos/huggingface/lerobot/pulls/5834)（6e88a0a5）举了一个例子，同样是归一化后的零，在一套数据上可能代表 10 度，在另一套上代表 50 度。[转换代码](https://api.github.com/repos/huggingface/lerobot/pulls/5834/files?per_page=100)让 batch_to_transition 把 dataset_index 带进元数据，往返转换后仍可追溯每行来源。后续处理器还需自行按行选择并检查统计量。

工厂复训前，固定示教集修订，逐列比对关节名称、单位、排除列表和统计文件，再逐行验证来源和反归一化角度。最后分开回放夹爪开合与关节增量，实机另验安全边界、成功率和训练吞吐。现有仿真数据处理结果没有提供这些指标。

[LeRobot 主线记录](https://api.github.com/repos/huggingface/lerobot/commits?per_page=15)
