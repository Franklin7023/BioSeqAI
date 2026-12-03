# 第三方软件、模型与数据

本仓库原创源码和文档使用 [MIT License](../LICENSE)。原有著作权声明和第三方许可继续适用。

| 组件 | 使用方式与许可范围 |
| --- | --- |
| React、React Router、Vite、Tailwind CSS、Zod、FastAPI、Uvicorn | 来自上游包，随各自许可分发。前端精确版本见 `frontend/package-lock.json`，后端版本约束见 `backend/pyproject.toml`。 |
| Lucide 图标、Biopython | Lucide 的 ISC 声明及其 Feather 来源声明随包提供。Biopython 提供其项目许可。 [Lucide 许可](https://lucide.dev/license) · [Biopython 许可](https://github.com/biopython/biopython/blob/master/LICENSE.rst) |
| GENA-LM | AIRI 源码仓库采用 MIT，固定分支模型代码含 Apache-2.0 声明，权重分支未明确标注再分发许可。依据 [启动子模型说明](promoter.md)在本地配置，公开托管或再分发前需核对权重条款。 |
| OpenSpliceAI | 第三方可选推理组件，上游采用 GPL-3.0。分发包含该组件的组合程序时，以适用的 GPL 条款处理，同时保留本项目原创部分的 MIT 声明。 [上游许可](https://github.com/Kuanhao-Chao/OpenSpliceAI/blob/369ec06283af59447195283a57d0384f4448ad03/LICENSE) · [剪接模型说明](splicing.md) |
| EPDnew、MANE、GRCh38 参考 FASTA | 从原始发布站单独获取。EPDnew 由 SIB 按 CC BY 4.0 发布，MANE 和 UCSC 文件遵循各自的数据政策。 [SIB EPD](https://www.expasy.org/resources/epd) · [NCBI 数据政策](https://www.ncbi.nlm.nih.gov/home/about/policies/) · [UCSC 参考 FASTA](https://hgdownload.soe.ucsc.edu/goldenPath/hg38/chromosomes/) |

发布仓库及基础容器保留安装和复现说明。参考文件、数据集、预训练权重与本地环境变量均从提交和镜像构建中排除。
