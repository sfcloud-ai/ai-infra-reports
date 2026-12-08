# 前沿小模型｜Inkling-2-Mini 的最终 Blend RMSNorm 补丁

## 合入代码与性能实验分开

vLLM #71920 于北京时间 12 月 8 日 13:16 合入。最终补丁将 blend RMSNorm 拆为 head／tail，并依据行数和 batch invariance 选 warp 数。最终同 head 源仍调用 `tldevice.tanh`。Inkling-2-Mini 模型卡列 26.4B 总参数、3.4B active，三次循环下列 5.4B effective active。评估显存驻留仍需核实际权重。[原 PR 与作者实验](https://github.com/vllm-project/vllm/pull/71920) · [最终同 head diff](https://api.github.com/repos/vllm-project/vllm/pulls/71920/files?per_page=100) · [官方模型卡](https://huggingface.co/thinkingmachines/Inkling-2-Mini/raw/main/README.md)

作者正文的 B200、TP1、DSpark DL7、greedy spec_bench 对照，在并发 1–64 报告服务吞吐提高 1.6%–3.8%。同一正文另列 nsys 单核平均 14.71→3.78 µs。这些组合实验的描述含硬件近似 tanh，无法归到最终保留 `tldevice.tanh` 的合入代码。原文消融表把 head／tail 加原 tanh 和加近似 tanh 的路径分列，可以据此设计同提交复验。[测试组合、单核与服务对照](https://github.com/vllm-project/vllm/pull/71920)
