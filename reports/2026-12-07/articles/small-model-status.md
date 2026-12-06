# 前沿小模型｜MI350X VF 热挂 Qwen3-4B 权重

SGLang #54956 于北京时间 12 月 6 日 14:25 合入。daemon 与引擎沿用 socket 协议，每个 HIP VMM allocation 传一个 POSIX FD，引擎将权重只读映射到自己的虚拟地址区间。引擎的映射在 daemon 退出后仍保持底层 allocation 存活。打包遇到新分配与源权重无法同时驻留时，仅把对应的源权重临时移到 Host。[原 PR、同构建约束及测试](https://github.com/sgl-project/sglang/pull/54956) · [HIP VMM 与加载补丁](https://api.github.com/repos/sgl-project/sglang/pulls/54956/files?per_page=100)

作者在测试提交 06d30ee0b7、MI350X VF、Qwen3-4B-Instruct-2507、TP1 测量。全量 decode graph 批大小 1、2、4。先启动一台从磁盘加载的新引擎作基线，再有两个新客户端依次附着同一已就绪 daemon。权重加载为磁盘 1.93 秒、热挂 0.74／0.73 秒，启动到 HTTP 健康为 30.53 秒、26.02／26.06 秒。daemon 的 15.51 秒就绪时间单独测量。两客户端用三条输入逐条对比每条 48 个 greedy token，第二客户端在 daemon 被终止并清空 prefix cache 后复核。[MI350X VF 原表与 daemon 退出复核](https://github.com/sgl-project/sglang/pull/54956)

共享合同要求同模型、同构建和同内核布局参数，fingerprint 只拦常见不匹配。同模型权重映射与本地 KV 生命周期各自独立。MI300X FNUZ 的拒绝仅有 mock，B200 则是另一模型的独立 CUDA smoke，不能作为 HIP VF 的实机证据。[不同平台的证据边界](https://github.com/sgl-project/sglang/pull/54956)
