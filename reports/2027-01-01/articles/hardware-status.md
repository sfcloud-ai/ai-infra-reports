# B200 长提示解码，把两级流水加到五级

## 把等待下一批 K、V 的时间利用起来

分组查询注意力（GQA）让多个查询头共用一组键和值。解码时，内核需要间接读取下一批 K、V，计算可能因此停下来。SGLang #61058 把 Triton 流水由两级加到五级，让多批加载与计算重叠。[PR #61058](https://github.com/sgl-project/sglang/pull/61058) · [合入补丁](https://api.github.com/repos/sgl-project/sglang/pulls/61058/files?per_page=100)

适用条件是 SM100 或 SM103、BF16、批量不超过 4、每个 KV 头至少对应 4 个查询头、头宽为 128。作者保留了原有分块形状、线程束数量、切分边界和第二阶段归约。早期宽分块方案曾改变累加顺序，在长提示上出现可重复的输出差异，最终对照已移除该方案和树形归约。

## 同一长度，分开看目录问答与合成输入

作者用单张 B200、Qwen3-8B、TP1、Triton 注意力，页长 1，关闭 radix 缓存，对照 bc8b359b 与 e2d42912。输入 19,154 个词元，生成 64 个，并发 2。两对启动按 BA、AB 排列，每次预热后每种负载跑三轮，每轮八个请求。

| 负载 | 主线输出词元/秒 | 改动后 | 序列完全相同 |
| --- | ---: | ---: | ---: |
| 长目录问答 | 65.75 | 72.63 | 47/48 |
| 合成词元 | 65.87 | 72.56 | 48/48 |

两次改动版启动与第二次主线启动在长提示上全部一致，第一次主线启动有一条不同。22 组直接内核比较均逐位相同。换用更大批量时，应先确认是否仍走五级路径。

跨仓四类各读两页，160 行涉及 145 个仓库，18 行推送时间在窗外，均有下一页。[计算第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-30T22%3A20%3A00Z..2026-12-31T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+kernel+matrix+throughput+inference+in%3Areadme+pushed%3A2026-12-30T22%3A20%3A00Z..2026-12-31T22%3A20%3A00Z&sort=updated) · [数据通路第一页](https://api.github.com/search/repositories?order=desc&page=1&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-30T22%3A20%3A00Z..2026-12-31T22%3A20%3A00Z&sort=updated) · [第二页](https://api.github.com/search/repositories?order=desc&page=2&per_page=20&q=is%3Apublic+GPU+RDMA+transfer+storage+in%3Areadme+pushed%3A2026-12-30T22%3A20%3A00Z..2026-12-31T22%3A20%3A00Z&sort=updated)
