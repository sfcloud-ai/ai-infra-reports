# 制造业具身智能训练｜用接触信号评估动作，用关节残差补动作

## 专题检索范围

主窗的定向 arXiv Atom 查询返回零条，另一个 cs.RO 展示页读到 94 条中的前 50 条。LeRobot 的 closed PR 读两页，首页并非严格倒序，两页所见未检出窗内 merge，仍有第三页。下面两篇都是主窗之前的 72 小时回看。[定向 Atom 查询](https://export.arxiv.org/api/query?max_results=30&search_query=%28cat%3Acs.RO+AND+%28all%3A%22robot+manipulation%22+OR+all%3A%22robot+learning%22+OR+all%3A%22vision+language+action%22%29%29+AND+submittedDate%3A%5B202612102220+TO+202612112220%5D&sortBy=submittedDate&sortOrder=descending&start=0) · [cs.RO 展示页](https://arxiv.org/list/cs.RO/recent) · [LeRobot 首页](https://api.github.com/repos/huggingface/lerobot/pulls?direction=desc&per_page=100&sort=updated&state=closed) · [LeRobot 第二页](https://api.github.com/repositories/748713144/pulls?direction=desc&page=2&per_page=100&sort=updated&state=closed)

## TouchMeter 用接触事件标注任务进度

v1 提交于 12 月 10 日 17:31:21 UTC。作者用视觉、光学触觉和夹爪状态训练 Tactile Bridge Encoder，按交互关键帧监督任务进度，视觉路径也可单用 RGB。论文的 RBM-EVAL 仅 RGB 推断中，OOD Kendall τa 为 0.74。另一个 UniVTAC 验证使用冻结的触觉编码器，闭环评估每项任务用 17 个种子。表 3 报告平均闭环成功率 61.76%，其域内编码器对照为 58.82%。这两组分别衡量排序相关性和闭环任务成功率。[TouchMeter 提交记录](https://arxiv.org/abs/2612.17163) · [TouchMeter v1 正文](https://arxiv.org/html/2612.17163v1)

## GAS 为只记录运动的示范补关节指令

v1 提交于 12 月 10 日 18:59:32 UTC。作者以有动作标签的机器人数据训练生成模型，从 RGB 和关节时序预测控制指令相对实测关节状态的残差。离线补标可利用未来帧。论文先在七项任务中做开环实机回放，各组使用相同的手臂指令，只更换手部指令。随后用同一批手套示范、不同手部动作标签微调行为克隆策略，在杯沿抓取、杯顶抓取、叠毛巾、旋盖、试管插入五项任务上做闭环实机对照。每项任务、每种条件做 20 次实机试验，各条件共享随机初始物体配置。另有机器人遥操作示范基线，按示范条数和采集投入分别匹配。[GAS 提交记录](https://arxiv.org/abs/2612.17334) · [GAS v1 正文](https://arxiv.org/html/2612.17334v1)

实际工位采用时还需复测连续运行、异常恢复与节拍。本期来源给出的是论文的实验设置。
