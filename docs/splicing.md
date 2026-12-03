# 人类剪接位点预测

## 模型和数据来源

| 资源 | 版本及用途 |
| --- | --- |
| OpenSpliceAI Human MANE | 固定源码版本 `369ec06283af59447195283a57d0384f4448ad03` 的 10000 nt 上下文模型，加载作者发布的五个 PyTorch 权重。运行时使用 OpenSpliceAI 0.0.7。 [官方模型页](https://ccb.jhu.edu/openspliceai/content/pretrained_models/GRCh38_MANE.html) · [固定版本权重](https://github.com/Kuanhao-Chao/OpenSpliceAI/tree/369ec06283af59447195283a57d0384f4448ad03/models/openspliceai-mane/10000nt) |
| MANE RefSeq v1.3 | 人类 GRCh38 的 GFF3 转录本及外显子注释，坐标采用 1 基闭区间。下载文件包含 19,352 条 mRNA 记录及 204,311 条 exon 记录，其中 chr7 有 890 条 mRNA 记录。 [MANE 项目](https://www.ncbi.nlm.nih.gov/refseq/MANE/) · [固定版本下载](https://ftp.ncbi.nlm.nih.gov/refseq/MANE/MANE_human/release_1.3/MANE.GRCh38.v1.3.refseq_genomic.gff.gz) |
| GRCh38 参考序列 | 作者使用 GRCh38.p14。BioSeqAI 使用经过 UCSC 发布文件校验的 hg38 主染色体序列，复用启动子模块配置的本地参考目录。 [UCSC FASTA](https://hgdownload.soe.ucsc.edu/goldenPath/hg38/chromosomes/) · [原论文](https://pmc.ncbi.nlm.nih.gov/articles/PMC12575001/) |

OpenSpliceAI 上游采用 GPL-3.0 许可。BioSeqAI 按下方命令安装外部运行时，仓库中只保留调用逻辑。发布包含这一依赖的完整分发包时，须按 GPL 条款处理，同时遵循 MANE 和参考数据的来源条款。数据与权重均保存在 Git 忽略的本地目录。 [OpenSpliceAI 许可](https://github.com/Kuanhao-Chao/OpenSpliceAI/blob/369ec06283af59447195283a57d0384f4448ad03/LICENSE) · [NCBI 数据政策](https://www.ncbi.nlm.nih.gov/home/about/policies/)

## Windows 本地配置

在项目根目录执行，先按 README 配置好 Python 后端与前端。

```powershell
& .\.venv\Scripts\python.exe -m pip install --index-url https://download.pytorch.org/whl/cpu "torch==2.12.0"
& .\.venv\Scripts\python.exe -m pip install -e "./backend[dev,splice]"
& .\.venv\Scripts\python.exe -m pip install --no-deps "openspliceai==0.0.7"

$revision = "369ec06283af59447195283a57d0384f4448ad03"
$weightUrl = "https://raw.githubusercontent.com/Kuanhao-Chao/OpenSpliceAI/$revision/models/openspliceai-mane/10000nt"
$modelDir = "models/openspliceai-mane-10000"
$referenceDir = "data/promoter/reference"
New-Item -ItemType Directory -Force $modelDir, $referenceDir | Out-Null
foreach ($seed in 10..14) {
    $file = "model_10000nt_rs$seed.pt"
    $target = Join-Path $modelDir $file
    if (-not (Test-Path $target)) {
        Invoke-WebRequest "$weightUrl/$file" -OutFile $target
    }
}
$chr7 = Join-Path $referenceDir "chr7.fa.gz"
if (-not (Test-Path $chr7)) {
    Invoke-WebRequest "https://hgdownload.soe.ucsc.edu/goldenPath/hg38/chromosomes/chr7.fa.gz" -OutFile $chr7
}
```

这里使用上游 PyTorch 网络模块。OpenSpliceAI 完整 CLI 的依赖 `pysam` 没有适用于本机 Windows Python 3.13 的预构建包，单独安装推理所需依赖可在 Windows 运行此功能。需要使用官方训练及完整 CLI 时，参照上游支持的环境。 [上游安装文档](https://ccb.jhu.edu/openspliceai/content/installation.html)

可用 `BIOSEQAI_SPLICE_MODEL_DIR` 和 `BIOSEQAI_PROMOTER_REFERENCE_DIR` 指定权重和参考文件位置，相对路径从项目根目录解析。五份权重约 14.4 MB，首次推理会逐个校验 SHA-256 并在 CPU 加载。

## 接口和坐标

| API | 用法 |
| --- | --- |
| `GET /api/v1/splicing/status` | 查询模型加载状态、上下文要求和已配置染色体 |
| `POST /api/v1/splicing/predict` | 例如 `{"chromosome":"chr7","start":290169,"end":291488,"strand":"+","molecule":"RNA"}`。可选传入 `sequence` 核对参考序列。 |

服务读取 1–5000 nt 的目标窗口及两侧各 5000 nt 的 GRCh38 参考序列。选择前体 RNA 时，输入通过 U/T 对应关系核对后推理，结果以 RNA 字母显示。输入必须是所选链的天然连续片段。模型按位点输出背景、受体、供体三类分数，BioSeqAI 对五份权重的输出取平均，展示分数至少为 0.5 的供体和受体。预测不使用 GT/AG 模式过滤。此功能未做项目内概率校准或非典型剪接的分类型验证。

区间 `[start,end)`、基因组位置 `position` 和序列偏移 `offset` 均从 0 开始。偏移沿所选链的 5′ → 3′ 方向计数，正链位置为 `start+offset`，负链为 `end-1-offset`。供体对应上游外显子最后一个碱基，受体对应下游外显子第一个碱基。页面使用 1 基坐标，输入区间的终点包含在内。

在「功能识别 → 剪接位点预测」选 `chr7`、`290170–291488`、正链，即可复现 FOXL3 的 2 个供体和 2 个受体。负链示例为 PSMG3，`chr7:1567332–1570032`。两个示例均可留空参考序列。

## 留出染色体复测

作者使用人类染色体 1、3、5、7、9 作为留出测试染色体，并对验证及测试数据做同源过滤。本项目复用现成权重，没有重新训练或调整阈值。复测脚本读取真实 MANE v1.3 GFF3，按 chr7 坐标排序，每条链抽取最先满足条件的 6 条 MANE Select 多外显子转录本。要求起点至少 100,000、跨度不超过 5000 nt，同一链内样本互不重叠。脚本对 API 返回的位点类型与参考坐标做精确匹配。

| 位点 | 标注数 | 精确匹配 | 额外候选 | 漏检 | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 5′ 供体 | 25 | 21 | 2 | 4 | 91.30% | 84.00% | 87.50% |
| 3′ 受体 | 25 | 21 | 2 | 4 | 91.30% | 84.00% | 87.50% |

额外候选只表示该 MANE 转录本未标注该位点。样本局限于短转录本，且未复建作者用于整套测试的同源过滤，不宜外推到全基因组或用于估计罕见剪接类型性能。 [原论文留出划分与评估](https://pmc.ncbi.nlm.nih.gov/articles/PMC12575001/)

启动后端后可复测。

```powershell
New-Item -ItemType Directory -Force "data/splice" | Out-Null
$annotation = "data/splice/MANE.GRCh38.v1.3.refseq_genomic.gff.gz"
if (-not (Test-Path $annotation)) {
    Invoke-WebRequest "https://ftp.ncbi.nlm.nih.gov/refseq/MANE/MANE_human/release_1.3/MANE.GRCh38.v1.3.refseq_genomic.gff.gz" -OutFile $annotation
}
& .\.venv\Scripts\python.exe backend/scripts/evaluate_splicing.py $annotation
```
