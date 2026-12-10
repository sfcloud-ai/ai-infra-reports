# 模型架构｜Qwen4 稀疏注意力在 HIP 原位读 KV

## Qwen4 QSA 在 decode 与 target verify 直接访问 KV 池

SGLang #55190 在 HIP 后端用 `req_to_token` 定位选中的 KV，按 split-K 分段算注意力，再以 log-sum-exp 合并。旧路径先把每行约 2K 个选中 KV 打包进 scratch。部署仍可通过 `SGLANG_QSA_HIP_SPLITK_DECODE=0` 回退。[SGLang PR #55190](https://github.com/sgl-project/sglang/pull/55190) · [同 head 补丁](https://api.github.com/repos/sgl-project/sglang/pulls/55190/files?per_page=100)

作者在 MI355X 上用 graph replay 测 1–32 行，旧路径约 90–130 µs/层，新路径约 7–27 µs/层。BF16 数值与 PyTorch 稀疏 GQA 按 2e-2 容差比较。这里是单层路径测量，作者给出的 GSM8K 来自包含这条路径的整套 Day 0 实现，缺独立消融。[原 PR 实验段](https://github.com/sgl-project/sglang/pull/55190)

## 模型和官文的核查范围

Qwen 12 月 8 日的两次 README 更新解释已报道的 MTP 权重更新，本期保留这一交代。DeepSeek 与 GLM 以本次保留的模型目录和官方入口为限。智谱博客实际返回 404。研究页和发布说明可读，保留官方文章覆盖缺口。[Qwen 模型目录](https://huggingface.co/api/models?author=Qwen&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [Qwen 官文](https://qwen.ai/api/v2/article/retrieval?language=en-US&type=qwen_ai) · [DeepSeek 模型目录](https://huggingface.co/api/models?author=deepseek-ai&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [DeepSeek 官方文章](https://www.deepseek.com/news/) · [GLM 模型目录](https://huggingface.co/api/models?author=zai-org&direction=-1&expand=createdAt&expand=lastModified&expand=sha&limit=50&sort=lastModified) · [智谱博客入口](https://z.ai/blog) · [智谱研究页](https://www.zhipuai.cn/zh/research) · [Z.ai 发布说明](https://docs.z.ai/release-notes/new-released.md)
