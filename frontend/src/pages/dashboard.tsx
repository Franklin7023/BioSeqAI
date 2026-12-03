import { Link } from "react-router";
import { HealthStatus } from "../components/health-status";
import { PageHeading } from "../components/page-heading";
import { workspaces } from "../navigation";

export function Dashboard() {
  return (
    <div className="grid gap-6">
      <PageHeading
        title="序列分析工作台"
        description="从 DNA / RNA 基础统计到功能特征定位。"
      />
      <div className="dashboard-layout">
        <section className="panel" aria-labelledby="workspace-heading">
          <h2 id="workspace-heading">分析入口</h2>
          <ul className="workspace-links">
            {workspaces.map(({ path, label, summary, icon: Icon }) => (
              <li key={path}>
                <Link to={path} className="workspace-link">
                  <span className="workspace-icon"><Icon aria-hidden="true" size={19} /></span>
                  <span>
                    <strong>{label}</strong>
                    <span className="workspace-summary">{summary}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <HealthStatus />
      </div>
    </div>
  );
}
