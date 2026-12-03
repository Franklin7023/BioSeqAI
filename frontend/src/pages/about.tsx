import { PageHeading } from "../components/page-heading";

export function About() {
  return (
    <div className="grid gap-6">
      <PageHeading title="关于 BioSeqAI" description="面向 DNA / RNA 序列的科研分析工作台。" />
      <section className="panel grid gap-3" aria-labelledby="architecture-heading">
        <h2 id="architecture-heading">技术架构</h2>
        <dl className="project-details">
          <dt>前端</dt>
          <dd>React、TypeScript、Vite、Tailwind CSS</dd>
          <dt>后端</dt>
          <dd>Python、FastAPI</dd>
          <dt>接口</dt>
          <dd>版本化 REST API</dd>
        </dl>
        <a className="text-link" href="https://github.com/Franklin7023/BioSeqAI">
          GitHub 项目仓库
        </a>
      </section>
    </div>
  );
}
