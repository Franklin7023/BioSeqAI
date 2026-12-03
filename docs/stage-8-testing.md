# 阶段 8 集成测试与优化

## 验收结果

在 Windows、AMD Ryzen 7 5800H、Python 3.13.5、Node.js 24.15.0 上验证。前端使用 Vite 生产构建预览，后端为重新启动的 FastAPI，两个预训练模型均通过本地 CPU 加载真实权重。

| 检查项 | 结果 |
| --- | --- |
| 健康检查与路由 | OpenAPI 中的 8 个接口可用，测试覆盖成功响应、请求校验、413、422、503 和 CORS。 |
| 输入与校验 | 浏览器上传有 UTF-8 BOM、CRLF 和三条记录的 FASTA，两条有效记录可独立切换，空记录获得逐条提示。空粘贴、非法碱基、超长输入和参考序列不匹配均有回归覆盖。 |
| 基础统计 | 复核 RNA 样例的长度、GC 分母与未知碱基数。100,000 nt 可分析，100,001 nt 返回 `SEQUENCE_TOO_LONG`。 |
| ORF | 验证 DNA 负链、RNA 正链、翻译与跨页顺序，并检查 33,332 个候选时的分页行为。关闭两个模型后，基本统计和 ORF 仍可独立运行。 |
| 启动子与剪接 | 真实 GENA-LM 与 OpenSpliceAI 在同一人类 GRCh38 区段输出结果。用现有真实权重测试覆盖加载、参考约束、正负链坐标及资产缺失。 |
| 统一视图 | 浏览器在同一个 chr7 前体 RNA 窗口加载 1 个启动子候选、2 个供体、2 个受体和 5 个 ORF。选中局部位置 754 的受体时，详情显示 `chr7:290,653`。验证了轨道筛选、长序列跳转及末端边界。 |
| 浏览器 | Edge、Playwright Firefox 和 Playwright WebKit 通过相同的生产构建连通性脚本。实际检查了 1440 px 和 960 px 视口，已修复 WebKit 的横向溢出。 |
| 自动化检查 | 后端 79 项测试，前端 10 项测试全部通过。Ruff、ESLint、TypeScript 与 Vite 构建通过。GENA-LM 的上游 Transformers 兼容层有一条已知弃用提示。 |

## 修复记录

| 问题 | 调整与复测 |
| --- | --- |
| 导入多条 FASTA 后，启动子和剪接页无法切换当前记录 | 在三种识别入口共用记录选择器。浏览器验证选择 RNA 后，剪接页的「使用已导入序列」带入正确记录。 |
| 长序列中共享终止密码子的嵌套 ORF 重复翻译 | 在当前页内按阅读框和终止位置复用最长 ORF 的翻译，并按长度截取后缀。保留原有坐标、排序和响应结构。新增反向阅读框跨页翻译测试。 |
| WebKit 的六位数刻度撑宽序列轴 | 将刻度轴宽度限制在轨道列内。100,000 nt 末端场景下，960 px 视口的文档宽度从 1,027 px 恢复到 960 px。 |
| 启动子状态检查失败后可能保留上次可提交状态 | 状态检查失败时禁用提交，重新检查后按最新状态启用。 |

## 性能记录

本地回环 HTTP 单请求耗时，包含读取和解析响应。表内为预热后的中位数，每项测量 4–6 次。ORF 使用同一个 100,000 nt 稠密测试序列和第 1 页结果，变更前后在同一台机器运行。两类 AI 输入均为数据库中的原生 chr7 参考窗口。

| 场景 | 本次实测 |
| --- | ---: |
| 100,000 nt 基础统计 | 14.4 ms |
| 100,000 nt、33,332 个候选 ORF，第 1 页 | 287.0 → 91.5 ms，耗时下降约 68% |
| 启动子 300 bp | 212.8 ms |
| 剪接 5000 nt 目标区间 | 633.6 ms |

冷启动的首个模型请求含权重加载。新进程首次启动子请求约 6.1 秒，随后进入预热区间。结果视图浏览 100,000 nt 序列时每屏最多渲染 1,200 nt。上述耗时来自本地单请求测量。

## 复现方式

先按 README 完成安装，并按 [启动子模型](promoter.md)和[剪接模型](splicing.md)的说明配置权重与 chr7、chr22 参考文件。启动 FastAPI 后在项目根目录运行。

```powershell
& .\.venv\Scripts\python.exe -m pytest backend -q
& .\.venv\Scripts\python.exe -m ruff check backend
& .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
& .\.venv\Scripts\python.exe backend/scripts/benchmark_local_api.py
```

在另一个终端运行 `npm.cmd --prefix frontend run preview -- --port 4173 --strictPort`。浏览器检查通过 Playwright CLI 运行，可将 `msedge` 换为 `firefox` 或 `webkit`。若尚未配置对应驱动，先执行相同 CLI 的 `install-browser firefox` 或 `install-browser webkit`。

```powershell
npx.cmd --yes --package @playwright/cli@0.1.25 playwright-cli -s=bioseqai-smoke open http://127.0.0.1:4173/ --browser msedge
npx.cmd --yes --package @playwright/cli@0.1.25 playwright-cli -s=bioseqai-smoke run-code --filename frontend/tests/browser-smoke.js
```

WebKit 覆盖的是 Windows 上的 Playwright 引擎，macOS Safari 真机待验证。模型的独立性能评估与数据许可状态记录在各模型文档中。
