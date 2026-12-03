import { useEffect, useState } from "react";
import { Activity, CircleAlert, CircleCheck } from "lucide-react";
import { getHealth } from "../api/health";

type Connection =
  | { status: "checking" }
  | { status: "online"; version: string }
  | { status: "offline" };

export function HealthStatus() {
  const [attempt, setAttempt] = useState(0);
  const [connection, setConnection] = useState<Connection>({ status: "checking" });

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setConnection({ status: "offline" });
    }, 5000);

    getHealth(controller.signal)
      .then(
        (report) => {
          if (!controller.signal.aborted) {
            setConnection({ status: "online", version: report.version });
          }
        },
        () => {
          if (!controller.signal.aborted) setConnection({ status: "offline" });
        },
      )
      .finally(() => window.clearTimeout(timeout));

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  function retry() {
    setConnection({ status: "checking" });
    setAttempt((value) => value + 1);
  }

  return (
    <section className="panel health-panel" aria-labelledby="health-heading">
      <h2 id="health-heading">服务连接</h2>
      <div role="status" className="health-state">
        {connection.status === "checking" && (
          <>
            <Activity aria-hidden="true" size={20} />
            <p>正在检查后端服务…</p>
          </>
        )}
        {connection.status === "online" && (
          <>
            <CircleCheck className="health-ok" aria-hidden="true" size={20} />
            <div>
              <p>后端已连接</p>
              <p className="secondary-text">BioSeqAI API v{connection.version}</p>
            </div>
          </>
        )}
        {connection.status === "offline" && (
          <>
            <CircleAlert className="health-warning" aria-hidden="true" size={20} />
            <div>
              <p>无法连接后端</p>
              <p className="secondary-text">确认 FastAPI 已启动后重试。</p>
            </div>
          </>
        )}
      </div>
      {connection.status === "offline" && (
        <button className="button button-secondary" type="button" onClick={retry}>
          重新检查
        </button>
      )}
    </section>
  );
}
