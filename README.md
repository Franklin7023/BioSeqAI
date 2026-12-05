# BioSeqAI
DNA/RNA Sequence Analysis and Functional Prediction Platform

BioSeqAI 是面向 DNA / RNA 序列的科研分析工作台。V1.1 支持粘贴序列、批量导入 FASTA、逐条校验、基础统计、ORF 识别、序列工具箱，以及人类 GRCh38 启动子窗口分类和剪接位点预测。

| 功能 | 运行条件 |
| --- | --- |
| FASTA 导入、序列校验、基础统计、ORF、序列可视化、序列工具箱 | 基础前后端环境 |
| GENA-LM 启动子窗口分类 | [可选权重、参考数据和安装步骤](docs/promoter.md) |
| OpenSpliceAI 供体与受体预测 | [可选权重、参考数据和安装步骤](docs/splicing.md) |

<img src="docs/screenshots/sequence-analysis.jpg" alt="BioSeqAI 实际运行的序列分析工作台" width="950">

[V1.1 更新说明](CHANGELOG.md) · [V1.1 测试报告](docs/v1.1-testing.md) · [部署说明](docs/deployment.md)

| 序列工具箱 | 统一序列轨道 | 3D DNA 双螺旋 |
| --- | --- | --- |
| [反向互补实拍](docs/screenshots/toolkit.jpg) | [ORF 和滑窗轨道实拍](docs/screenshots/feature-browser.jpg) | [3D 与 ORF 联动实拍](docs/screenshots/dna-helix.jpg) |

## 环境要求

- Python 3.12 或以上
- 推荐 Node.js 24 或以上。也支持 Node.js 20.19+ 的 20.x 和 22.13+ 的 22.x
- npm

## Windows 本地启动

克隆仓库后，在项目根目录安装依赖。

```powershell
git clone https://github.com/Franklin7023/BioSeqAI.git
Set-Location BioSeqAI
python -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -e "./backend[dev]"
npm.cmd --prefix frontend ci
```

依赖安装完成后，Windows 可双击 [start.bat](start.bat) 启动后端与前端，并打开工作台。脚本使用前端 5174 和后端 8001，两个端口需可用。也可以按下面的命令分别启动。

在第一个终端启动 FastAPI。

```powershell
& .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload --reload-dir backend
```

在第二个终端启动 Vite。

```powershell
npm.cmd --prefix frontend run dev
```

浏览器打开 [BioSeqAI 首页](http://127.0.0.1:5173/)，首页的「服务连接」会显示后端检查结果。后端还提供 [健康检查](http://127.0.0.1:8000/api/v1/health) 和 [OpenAPI 文档](http://127.0.0.1:8000/docs)。

## 可选配置

默认配置可以直接启动。需要修改时，把根目录的 `.env.example` 复制成 `.env`。

| 变量 | 用途 |
| --- | --- |
| `BIOSEQAI_LOG_LEVEL` | 后端应用日志级别，默认 `INFO` |
| `BIOSEQAI_CORS_ORIGINS` | 浏览器可直接调用后端的来源，使用 JSON 数组 |
| `BIOSEQAI_DEV_BACKEND_URL` | Vite 本地代理的目标地址 |
| `BIOSEQAI_SEQUENCE_MAX_REQUEST_BYTES` | 单次请求大小，默认 2 MiB，计入 JSON 或上传表单的编码开销 |
| `BIOSEQAI_SEQUENCE_MAX_RECORDS` | 每批最多记录数，默认 100 |
| `BIOSEQAI_SEQUENCE_MAX_LENGTH` | 每条记录去除空白后的长度上限，默认 100,000 nt |
| `BIOSEQAI_PROMOTER_MODEL_DIR` | 可选的启动子模型目录，默认 `models/gena-promoter-d5f153f` |
| `BIOSEQAI_PROMOTER_REFERENCE_DIR` | 启动子和剪接模型共用的可选 UCSC hg38 染色体 FASTA 目录，默认 `data/promoter/reference` |
| `BIOSEQAI_SPLICE_MODEL_DIR` | 可选的 OpenSpliceAI 权重目录，默认 `models/openspliceai-mane-10000` |
| `BIOSEQAI_FRONTEND_DIST_DIR` | 可选的 Vite 生产构建目录，用于由 FastAPI 同源提供前端 |
| `VITE_API_BASE_URL` | 前端 API 基址，默认 `/api/v1`。分域部署时使用带版本路径的后端绝对地址，并配置 CORS |

## 序列分析

打开「序列分析」，粘贴一条纯序列或一段带标题的多记录 FASTA，也可以选择或拖入一个 UTF-8 或 ASCII 编码的 FASTA 文件。每条 FASTA 记录以 `>` 标题行开始。校验结果中的有效记录可以逐条切换，错误记录会显示修正提示。

- 去除常见 ASCII 空白并统一转成大写。非法字符位置从 1 开始，按去除空白的序列计算。
- 支持 IUPAC 歧义符号。单独统计未知碱基 `N` 和其他歧义符号。单条序列混用 `T` 与 `U` 会触发校验错误；两者都没有时，用户可以为当前记录指定 DNA 或 RNA。
- 各字符的比例以全长为分母。GC 和 AT/AU 含量以明确碱基为分母。没有明确碱基时，含量显示为「不可计算」。
- 原始序列和分析结果随当前浏览器会话保存在页面内存中，刷新页面会清空当前结果。

## ORF 识别

在「功能识别 → ORF 识别」可直接粘贴单条 DNA、RNA 或单条 FASTA。留空时分析当前导入记录。点击「开始识别 ORF」后可从结果跳转到序列视图。DNA 扫描正反各三框，RNA 扫描三个正向框。结果按核苷酸长度降序排列，相同长度按原序列起点、阅读框排序。

- 使用标准遗传密码。DNA 的起始密码子为 `ATG`，终止密码子为 `TAA`、`TAG`、`TGA`，RNA 使用对应的 `AUG`、`UAA`、`UAG`、`UGA`。
- 同一阅读框内，每个明确起始密码子与其后的第一个明确终止密码子配对。多个起始点可以共用同一个终止点。可能是终止密码子的歧义密码子会中断当前候选。其余歧义密码子由 Biopython 按标准密码表翻译，可出现 `X` 或 `B`、`Z`、`J` 等歧义氨基酸代码。
- 表格使用原序列的 1 基闭区间。起始列是区间左端，负链从较大坐标向较小坐标读取。长度包含终止密码子，氨基酸序列省略终止符。ORF 代表潜在编码区。

## 序列工具箱

打开侧边栏的「序列工具箱」，选择工具并粘贴一条不带 FASTA 标题的 5′→3′ 序列。默认自动识别 DNA 或 RNA，序列同时缺少 `T` 和 `U` 时请手动选择类型。三个工具均可在基础前后端环境中运行，默认每条序列上限为 100,000 nt。

| 工具 | 用法与核对示例 |
| --- | --- |
| 反向互补 | 输入 DNA `ATGC`，得到 3′→5′ 互补序列 `TACG` 和 5′→3′ 反向互补序列 `GCAT`。保留 IUPAC 模糊碱基的互补关系。 |
| 转录与翻译 | 输入编码链 `ATGGCTTTTTAA` 或模板链 `TTAAAAAGCCAT`，选 Frame 1，均得到 RNA `AUGGCUUUUUAA` 和氨基酸序列 `MAF*`。也可直接输入 RNA。 |
| 密码子统计 | 输入 RNA `AUGGCNAUGUAANN`，选 Frame 1。有效密码子有 3 个，`AUG` 出现 2 次（66.67%），`UAA` 出现 1 次（33.33%）。`GCN` 和末尾 `NN` 分别报告。 |

翻译使用标准遗传密码表，从所选阅读框起逐组转换完整密码子。标记 `AUG` 为可能的起始，`*` 表示终止，`X` 表示无法确定的氨基酸。结果保留终止后的完整密码子，可用于查看任意阅读框的翻译片段。明细位置按 RNA 的 5′ 端起始计算，第一个碱基为 1。

密码子统计以有效的完整密码子为分母，包含终止密码子，整张表可复制为 TSV。若没有有效密码子，频率显示为「—」。其他工具可复制生成的序列。浏览器剪贴板访问依赖 localhost 或 HTTPS 等安全上下文。

## DNA 启动子识别

在「功能识别 → DNA 启动子识别」可直接粘贴 300 bp DNA，并填写对应的人类 GRCh38 染色体、起始位置和链向。页面核对输入长度与碱基，后端核对参考序列后使用 GENA-LM 进行窗口分类。输入框留空时按坐标读取本地参考序列。安装方式、数据许可与实测记录见 [启动子模型说明](docs/promoter.md)。

## 剪接位点预测

在「功能识别 → 剪接位点预测」可对人类 GRCh38 的 DNA 或保留内含子的前体 RNA 窗口标记 5′ 供体和 3′ 受体。配置、坐标和评估记录见 [剪接位点模型说明](docs/splicing.md)。

## 结果可视化

导入序列或得到任一模型预测后，打开「结果可视化」，也可以从分析结果选择「在序列视图查看」。图例可筛选启动子窗口、5′ 供体、3′ 受体和 ORF。悬停、聚焦或选择标记可查看坐标、链向、模型分数或阅读框。通过每屏长度、滑块、上一段／下一段及序列位置跳转浏览长序列。

序列位置轴下方显示 GC 含量和 N 占比的滑动窗口轨道。可设置窗口大小和步长，悬停查看区间、比例和模糊碱基数量，点击曲线定位并标记对应区段。GC 以明确碱基为分母，N 占比以整个窗口为分母。

DNA 结果可通过「3D 双螺旋」查看当前区段中最多 36 个碱基对的理想化结构示意。点击二维轨道会在 3D 中定位对应特征。点击 3D 上的碱基或标记会同步更新原始序列、轨道和特征详情。可拖动旋转、滚轮缩放，或使用键盘方向键和片段位置滑块。

<img src="docs/screenshots/dna-helix.jpg" alt="结果页中 3D DNA 双螺旋与负链 ORF 标记联动" width="950">

参考窗口按染色体、坐标和重叠序列对齐。负链按所选链的 5′ → 3′ 方向显示，详情同时给出 1 基序列位置和基因组位置。仅有部分落在当前序列的特征保留完整基因组坐标。导入的普通 FASTA 按自身序列坐标浏览。ORF 使用原有分页接口，可按需载入更多标记。本页与分析页在同一浏览器会话内共享结果，刷新后需重新导入或运行分析。

使用已配置的 `chr7` 验证四类轨道时，先预测正链启动子窗口（起始位置 `290001`），再预测正链剪接区间 `289900–291488`。从剪接结果打开序列视图，点「识别当前序列 ORF」，将每屏长度调到 `1200 nt` 即可查看同一区间的标记。

## 接口约定

`GET /api/v1/health` 返回服务名、状态和版本。成功响应使用 `{"data": {...}}`。常见 HTTP 错误、请求校验错误和服务异常使用 `{"error": {"code": "...", "message": "..."}}`，并保留对应的 HTTP 状态码。

| 接口 | 输入 |
| --- | --- |
| `POST /api/v1/sequences/analyze` | JSON，例如 `{"text":"ACGTTNNRY"}`。可以用 `molecule` 指定 `DNA` 或 `RNA` |
| `POST /api/v1/sequences/analyze-fasta` | `multipart/form-data`，文件字段为 `file` |
| `POST /api/v1/sequences/orfs` | JSON，例如 `{"sequence":"ATGGCATAA","molecule":"DNA"}`。可选 `offset`，默认 0 |
| `POST /api/v1/toolkit/reverse-complement` | JSON，例如 `{"sequence":"ATGC","molecule":"DNA"}`。可省略 `molecule` 以自动识别 |
| `POST /api/v1/toolkit/translate` | JSON，例如 `{"sequence":"TTAAAAAGCCAT","strand":"template","frame":1}`。可选 `molecule`、`offset`，每页最多 100 条密码子明细 |
| `POST /api/v1/toolkit/codon-usage` | JSON，例如 `{"sequence":"AUGGCNAUGUAANN","frame":1}`。可选 `molecule`。频率使用 0 到 1 的比例，分母为 0 时返回 `null` |
| `GET /api/v1/promoters/status` | 返回本地模型与参考数据的配置情况 |
| `POST /api/v1/promoters/predict` | JSON，例如 `{"chromosome":"chr22","start":16821625,"strand":"-"}`。可选 `sequence`，用于核对参考序列 |
| `GET /api/v1/splicing/status` | 返回剪接模型状态和已配置染色体 |
| `POST /api/v1/splicing/predict` | JSON，例如 `{"chromosome":"chr7","start":290169,"end":291488,"strand":"+"}`。可选 `molecule` 与 `sequence` |

序列接口成功响应中的 `records` 按输入顺序排列。每条记录的 `status` 为 `valid` 或 `invalid`。有效记录包含标准化序列和 `statistics`，其中 `*_fraction` 使用 0 到 1 的比例。无效记录包含逐条错误。整批格式错误返回 422，超出请求大小限制返回 413。

ORF 接口返回 `offset`、`limit`、`total` 及本页 `orfs`，每页最多 25 个。ORF 的 `start` 和 `end` 使用标准化原序列的 0 基半开区间。若长度为 `L` 的反向互补序列上命中 `[s,e)`，则返回原序列的 `[L-e,L-s)`。`frame` 的正负表示链向，绝对值表示从该方向序列起点算起的阅读框。

## 源码与测试

V1.1 的工具箱与原有功能回归结果见 [V1.1 测试报告](docs/v1.1-testing.md)。初版的联调、浏览器兼容性与长序列耗时见 [阶段 8 测试报告](docs/stage-8-testing.md)。

- `frontend/src/pages` 包含页面，`components` 包含导航和共用组件，`api` 负责 HTTP 请求与响应读取。
- `frontend/src/styles/theme.css` 集中管理主题颜色、字体、圆角与阴影，`app.css` 管理布局和基础组件样式。
- `frontend/src/features/sequence-analysis` 包含校验记录列表和统计组件。
- `frontend/src/features/toolkit` 包含工具箱表单、翻译明细和密码子统计图表。
- `frontend/src/features/results` 包含统一序列轨道、局部组成曲线、3D 双螺旋及坐标联动。
- `backend/app/api` 包含 REST 路由和响应模型，`backend/app/sequences` 包含序列解析、校验和统计，`backend/tests` 包含算法和接口测试。

```powershell
& .\.venv\Scripts\python.exe -m pytest backend
& .\.venv\Scripts\python.exe -m ruff check backend
& .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

## 部署与许可

可在 [Docker 或 Render](docs/deployment.md) 部署前端和 API。基础镜像可运行序列分析、ORF、工具箱和结果可视化，两个模型需要按各自文档配置。

项目原创源码使用 [MIT License](LICENSE)。第三方组件、可选模型权重与参考数据的条款见 [第三方声明](docs/third-party.md)。
