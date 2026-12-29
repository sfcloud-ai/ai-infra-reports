# 模型服务与 GPU 超配：引擎退出后，每卡为何仍占 72,730 MiB？

如果调度器看到计算进程退出就让另一模型进场，可能把同一块显存分配两次。四张 GB200 的重启实验中，计算进程已经不可见，独立的 WeightVault 仍在每卡持有 72,730 MiB。把这部分容量留给原模型，换来的是更短的重启等待。

## 重启省下的时间花在哪里

vLLM 于 12 月 29 日 16:03 UTC 合入 [#76924](https://api.github.com/repos/vllm-project/vllm/pulls/76924)（37a335e1）。[实现](https://api.github.com/repos/vllm-project/vllm/pulls/76924/files?per_page=100) 用 vllm preload 启动独立托管进程，经本机套接字传递权重映射句柄。重启的实例指定 --load-format ipc_cache，按 WeightCacheKey 核对能否复用。运维需要分开处理缓存未命中、键冲突和异常，不能假定每次都能自动回退。这条路径还不支持 reload。

开发阶段用 DeepSeek-V4.1-Flash，PR 未标明具体权重修订，[1214 模型卡](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/main/README.md) 仅供参考。实验采用 TP4、EP4，最大长度 4096，显存利用率参数 0.85。首次填充至健康检查通过需 859.36 秒，本机复用需 461.37 秒，缩短 46.3%。另两条路径中，磁盘加载的供体需 705.96 秒，跨机 ModelShare 需 615.68 秒。这个降幅以首次填充为基线，衡量启动过程，尚无最终合并版在线吞吐对照。

## 另一端的风险是把主存表搬错地方

同日 15:46 UTC 合入的 [#75485](https://api.github.com/repos/vllm-project/vllm/pulls/75485)（8aa32d48）处理混合层。一层中既有要卸载的设备权重，又可能有原本就住在主存的 Engram 表。[新预取逻辑](https://api.github.com/repos/vllm-project/vllm/pulls/75485/files?per_page=100) 只选加速器权重。禁用统一虚拟寻址时，回退路径按名称追踪已卸载的权重，同一次包装调用中让别名复用设备副本，避免整张表意外进入显存。

Ascend 910B2C 上八项新增、七项既有检查通过，三层 Llama 的 24 个贪心生成词元一致。完整 Engram、CUDA、ROCm 和图回放仍待验证。复测要改变参数注册顺序，覆盖别名和跨层共享，检查预取槽何时拒绝共享，并记录每步搬迁字节与峰值显存。

## 给调度器的三个检查点

不同模型各算独立权重。同模型也要核对键和物理映射后才能扣除重复占用。逐卡把托管进程持有量与实例映射对齐，再为每个实例单列 KV、工作区、通信、计算图和安全余量。权重复用并不说明 KV 可以共享。

容量核算之外，按[设备隔离条件](https://docs.nvidia.com/datacenter/tesla/mig-user-guide/latest/) 分别测试两个租户并发、抢占释放与重启命中。比较留驻成本和节省的启动时间，同时检查尾延迟能否满足服务目标。两项改动均已合入，尚未确认进入稳定版，也没有据此放宽超配比例的依据。
