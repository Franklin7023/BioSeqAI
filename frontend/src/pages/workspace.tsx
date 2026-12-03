import { Link } from "react-router";
import { PageHeading } from "../components/page-heading";

type WorkspaceProps = { title: string; description: string; availability: string };

export function Workspace({ title, description, availability }: WorkspaceProps) {
  return (
    <div className="grid gap-6">
      <PageHeading title={title} description={description} />
      <section className="panel grid gap-3" aria-labelledby="availability-heading">
        <h2 id="availability-heading">功能待接入</h2>
        <p className="secondary-text">{availability}</p>
        <Link to="/" className="button button-secondary">返回首页</Link>
      </section>
    </div>
  );
}
