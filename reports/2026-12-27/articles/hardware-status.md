# 四张 GB300 跑长请求，纯解码快 34%，输出吞吐提高 5.1%

## 先看有多少请求能同时运行

SGLang #32795 为目标模型的普通解码接入 TRTLLM MHA 上下文并行。该路径要求预填充和解码部署在一起、不启用推测解码、DCP 组内持有相同的 KV 头，预填充另用其他后端。作者用四张 GB300、TP4 和 Qwen3.5-397B-A17B-FP8，用随机词元构造 64 个请求，每个输入 131,072 个词元、输出 4,096 个。DCP1 的 KV 池只能让 35 个请求同时运行，另 29 个排队。DCP4 可同时运行全部 64 个。[PR #32795](https://github.com/sgl-project/sglang/pull/32795) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/32795/files?per_page=100)

## 再固定并行度，比较解码后端

两组都用 DCP4 和 Triton 预填充。换用 TRTLLM MHA 后，满并发时服务日志记录的纯解码速度从 2,102–2,122 升至 2,812–2,840 词元/秒。把预填充时间也算进来，输出吞吐从 390.0–390.7 升至 410.0–410.5 词元/秒。作者在提交 29358563dbc 上测量，每组使用独立同型节点，跑四轮去掉首轮。短请求没有填满缓存时，DCP4 整体反而更慢。

![四张 GB300，TP4、DCP4，随机词元输入 131072、输出 4096、并发 64。TRTLLM MHA 相对 Triton 的纯解码速度按满并发日志计算提高 34%，输出吞吐提高 5.1%。](assets/dcp.png)

## 长短请求混跑，排序放在合批时

#37208 在 SM103 的 trtllm_mha 路径合批时按 KV 长度稳定降序排列，让长请求先开始。双批次重叠与 HiSparse 仍保留合批顺序。作者早期原型每层都在图内重排，短上下文注意力慢了 20%–36%。合入方案避开逐层搬运。作者用 GSM8K 检查准确性，另用四张 GB300、TP4、MTP 跑 Qwen3.5-397B-A17B-FP8 服务对照。预热 64 个长度为 6K–120K 的共享前缀后，1,024 个请求以 256 并发运行，每组交替跑三轮，输出吞吐中位数从 5,020 升至 5,488 词元/秒，增幅 9.3%。冷缓存未测。[PR #37208](https://github.com/sgl-project/sglang/pull/37208) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/37208/files?per_page=100)

跨仓四类查询各读两页，共 160 行、145 个仓库，21 行推送时间在窗外，四类均有下一页。[计算第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-25T22%3A20%3A00Z..2026-12-26T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-25T22%3A20%3A00Z..2026-12-26T22%3A20%3A00Z&sort=updated) · [数据通路第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-25T22%3A20%3A00Z..2026-12-26T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-25T22%3A20%3A00Z..2026-12-26T22%3A20%3A00Z&sort=updated)
