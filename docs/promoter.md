# 人类启动子窗口分类

## 模型与数据

- 使用 AIRI 的 GENA-LM `bert-base-t2t` 下游权重 `promoters_300_run_1`，固定至 `d5f153fd90c994d45f14463bff5c335031967dab`。预训练模型以人类 DNA 为基础，启动子任务基于人类 hg38。直接加载作者训练好的分类头和权重，本项目本轮未重新训练。 [固定版本模型文件](https://huggingface.co/AIRI-Institute/gena-lm-bert-base-t2t/tree/d5f153fd90c994d45f14463bff5c335031967dab)
- EPDnew 人类 006 版收录 29,598 条经过实验数据支持的启动子注释，覆盖 16,455 个基因。SGA 提供参考序列 ID、1 基 TSS、链向和名称。SIB 资源页标注 CC BY 4.0。 [EPDnew 人类数据](https://epd.expasy.org/epd/human/human_database.php) · [官方 SGA 下载](https://epd.expasy.org/ftp/epdnew/H_sapiens/006/Hs_EPDnew_006_hg38.sga) · [SIB 许可说明](https://www.expasy.org/resources/epd)
- 作者公开的 300 bp FASTA 以同向 TSS 为参考，范围为 −249 到 +50。CSV 字段为 `sequence` 和 `promoter_presence`。标签 1 是 EPDnew 正例窗口，标签 0 是作者脚本构造的对照，参考基因组的任意无注释片段不能直接视为同定义负例。 [数据准备说明与源文件](https://github.com/AIRI-Institute/GENA_LM/tree/ed71502f71538ea1e28485381ac94fcae7211818/downstream_tasks/promoter_prediction)
- 参考序列使用 UCSC hg38 官方染色体 FASTA，按官方清单核验文件。模型代码及其依赖许可、模型权重条款、数据许可各自适用。AIRI GitHub 仓库为 MIT，固定权重分支未明确标注权重再分发许可。本仓库通过链接引用权重，不打包数据和权重。对外提供模型服务前先核对该权重的使用条款。 [UCSC 下载与公共使用说明](https://hgdownload.soe.ucsc.edu/goldenPath/hg38/chromosomes/) · [AIRI 源码许可](https://github.com/AIRI-Institute/GENA_LM/blob/main/LICENSE)

## 本地配置

在仓库根目录运行，先按 README 配置项目环境。仅使用序列统计和 ORF 时，可以跳过本节。

```powershell
& .\.venv\Scripts\python.exe -m pip install --index-url https://download.pytorch.org/whl/cpu "torch==2.12.0"
& .\.venv\Scripts\python.exe -m pip install -e "./backend[dev,promoter]"

$revision = "d5f153fd90c994d45f14463bff5c335031967dab"
$modelUrl = "https://huggingface.co/AIRI-Institute/gena-lm-bert-base-t2t/resolve/$revision"
$modelDir = "models/gena-promoter-d5f153f"
$referenceDir = "data/promoter/reference"
New-Item -ItemType Directory -Force $modelDir, $referenceDir | Out-Null
foreach ($file in "config.json", "tokenizer.json", "modeling_bert.py", "pytorch_model.bin") {
    $destination = Join-Path $modelDir $file
    if (-not (Test-Path $destination)) {
        Invoke-WebRequest "$modelUrl/$file" -OutFile $destination
    }
}
$chr22 = Join-Path $referenceDir "chr22.fa.gz"
if (-not (Test-Path $chr22)) {
    Invoke-WebRequest "https://hgdownload.soe.ucsc.edu/goldenPath/hg38/chromosomes/chr22.fa.gz" -OutFile $chr22
}
```

权重约 443 MB。其他常染色体及 X、Y 也可从同一个 UCSC 目录下载对应的 `chrN.fa.gz`。保留原压缩文件，后端按固定发布文件的散列校验。可在 `.env` 中设置 `BIOSEQAI_PROMOTER_MODEL_DIR` 与 `BIOSEQAI_PROMOTER_REFERENCE_DIR`，相对路径从项目根目录解析。

启动前后端后，进入「功能识别 → DNA 启动子识别」。例如选择 `chr22`、起始位置 `16821626`、负链，DNA 留空，直接读取参考窗口。也可粘贴该链的 300 bp DNA，服务会比较它与指定参考窗口。窗口坐标在 API 内使用 0 基半开区间，在页面上显示为 1 基闭区间。

## 接口与结果

| API | 用法 |
| --- | --- |
| `GET /api/v1/promoters/status` | 返回模型状态、固定版本和已配置文件的染色体 |
| `POST /api/v1/promoters/predict` | JSON 如 `{"chromosome":"chr22","start":16821625,"strand":"-"}`，可选字段 `sequence` |

后端首次预测时校验全部模型文件并加载权重。预处理遵循作者的 BPE 分词、特殊标记和 128 token 输入长度。结果使用正类 softmax 分数，0.5 是界面候选阈值，分数未经本项目校准。候选结果高亮被分类的整个 300 bp 窗口；当前权重只提供窗口分类。资产不可用时接口返回 503，页面显示对应状态。

## 数据核验与本地实测

固定 GitHub 版本的公开 CSV 含 59,196 行，正负各 29,598 行，全部为 300 bp。检查得到 120 行精确重复，2 行存在非 A/C/G/T 碱基，未发现相同序列对应冲突标签。按作者公开的分层五折脚本重建划分后，93 条不同序列出现于多个折。以公开脚本的第 1 组划分为例，训练折 1–3 与测试折 5 有 20 条完全相同的序列。模型分支没有可核验的逐样本训练清单，因此这些划分不作为本项目的独立测试集。

下表是本地 CPU 实际调用 API 的结果。两个标注示例都出现在作者公开正例中。三个无 EPDnew 位点的例子用于观察模型在原生参考窗口上的行为，缺少注释可能源于覆盖范围，无法给它们指定确定的负标签。

| GRCh38，1 基闭区间 | 链向 | 窗口中的 EPDnew 注释 | 正类分数 |
| --- | --- | --- | ---: |
| chr22:16821626–16821925 | − | XKR3_2 | 76.50% |
| chr22:17036984–17037283 | + | IL17RA_2 | 93.53% |
| chr22:20000001–20000300 | + | 无 | 88.49% |
| chr22:25000001–25000300 | + | 无 | 98.05% |
| chr22:30000001–30000300 | + | 无 | 97.88% |

作者论文表 3 给出的相同架构、相同窗口长度的 EPDnew 任务结果为跨运行平均 F1 89.88%。这个数值只适用于论文实验。BioSeqAI 已验证真实推理及坐标，尚缺独立测试集和原生参考窗口上的阈值验证，当前无法据此估计部署场景的误报率。 [论文表 3](https://academic.oup.com/view-large/502560043)
