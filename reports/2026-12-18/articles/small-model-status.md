# 小模型｜Decision 8B 用同一套 PyTorch 流程比较两种微调

本期新增证据来自 NVIDIA 的领域微调和导出教程。它展示如何让已有的 Nemotron 3.5 Decision 8B 适应自定义分类体系，模型权重的首次发布不重复登记。[NVIDIA 微调教程](https://developer.nvidia.com/blog/fine-tune-nvidia-nemotron-3-5-decision-with-pytorch/) · [技术文章目录](https://developer.nvidia.com/blog/)

## 一轮训练之后，准确率衡量什么

作者从 FinHeadlineMix 取合成财经标题子集，用 Nemotron 3 Super 提供参考标签，在 35 个事件类别上测试。原始模型准确率为 54.9%。LoRA 和全量微调各训练一轮后，测试准确率均超过 91%。两种方法使用共享的 PyTorch 训练循环和 FSDP2 工具，每次使用 GB200 NVL72 的一个计算托盘，共四张 Blackwell GPU。

该指标衡量模型在这套测试数据上与参考标签的一致程度。若要决定是否采用更省训练参数的 LoRA，建议先对两条路径的导出结果逐条复核，再用按日期留出的真实标题和人工标签比较少数类别召回率。合成数据的准确率不足以判断真实业务中的泛化能力。
