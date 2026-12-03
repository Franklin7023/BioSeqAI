# 生产部署

BioSeqAI 的构建产物可以由 FastAPI 同源提供。浏览器使用相对地址 `/api/v1`，刷新「功能识别」或「结果可视化」页面时服务器直接返回应用入口。开发时仍可分别启动 Vite 和 FastAPI。

## 本地验证生产构建

在项目根目录执行。按 README 安装依赖后，以下命令使用同一个端口为页面和 API 提供服务。

```powershell
npm.cmd --prefix frontend run build
$env:BIOSEQAI_FRONTEND_DIST_DIR = "frontend/dist"
& .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8010
```

打开 [BioSeqAI](http://127.0.0.1:8010/) 并检查 [API 健康状态](http://127.0.0.1:8010/api/v1/health)。

## Docker

容器构建前端并安装基础后端运行时，监听环境变量 `PORT` 指定的端口，默认 10000。Docker 构建上下文只读取应用源码和依赖声明。

```powershell
docker build -t bioseqai:local .
docker run --rm -p 127.0.0.1:8010:10000 bioseqai:local
```

## Render

使用 Render 的 **Web Service（Docker）** 同源托管前端和 FastAPI。仓库根目录的 `render.yaml` 提供免费的 Blueprint，并将 `/api/v1/health` 设为健康检查。该部署需要可用的 Render 工作区，并需要它能够读取 GitHub 仓库。 [Render Docker](https://render.com/docs/docker) · [Blueprint 配置](https://render.com/docs/blueprint-spec)

在 Render Dashboard 中新建 Blueprint，选择本仓库并核对计划为 Free。应用部署成功后，使用工作区实际分配的域名验证首页、`/results`、`/api/v1/health` 和一次 DNA 分析。免费实例空闲后可能休眠。 [免费实例行为](https://render.com/docs/free)

公开轻量镜像支持序列导入、统计、ORF 和序列可视化。两个 AI 面板会通过状态接口提示模型未配置。完整推理环境见 [启动子模型](promoter.md)和[剪接模型](splicing.md)。准备另行托管模型时，需要独立确认权重使用条款、服务内存和数据配置。

## 分域部署

也可以将 `frontend/dist` 交给有 SPA 路由回退能力的静态托管。构建前设置 `VITE_API_BASE_URL` 为 FastAPI 的 HTTPS 完整 API 地址（含 `/api/v1`），并将前端实际来源加入后端环境变量 `BIOSEQAI_CORS_ORIGINS` 的 JSON 数组。浏览器可见的 `VITE_*` 变量只适合放公开配置。

校验路径包括首页的服务连接、直接刷新 `/features`、直接刷新 `/results`、有效与非法序列分析，以及缺少模型时的状态提示。测试覆盖和本地结果见 [阶段 8 测试报告](stage-8-testing.md)。
