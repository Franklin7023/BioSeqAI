import { Link, useSearchParams } from "react-router";
import { PageHeading } from "../components/page-heading";
import { ToolkitPanel } from "../features/toolkit/toolkit-panel";
import { toolkit } from "../navigation";

const tools = [
  { id: "reverse-complement", label: "反向互补" },
  { id: "translate", label: "转录与翻译" },
  { id: "codon-usage", label: "密码子统计" },
] as const;

export function Toolkit() {
  const [params] = useSearchParams();
  const selected = tools.find((tool) => tool.id === params.get("tool")) ?? tools[0];

  return (
    <div className="grid gap-6">
      <PageHeading title={toolkit.label} description={toolkit.summary} />
      <nav aria-label="序列工具" className="flex flex-wrap gap-2">
        {tools.map((tool) => (
          <Link
            key={tool.id}
            to={tool.id === tools[0].id ? toolkit.path : `${toolkit.path}?tool=${tool.id}`}
            aria-current={tool.id === selected.id ? "page" : undefined}
            className={`button ${tool.id === selected.id ? "button-primary" : "button-secondary"}`}
          >
            {tool.label}
          </Link>
        ))}
      </nav>
      <ToolkitPanel key={selected.id} tool={selected.id} label={selected.label} />
    </div>
  );
}
