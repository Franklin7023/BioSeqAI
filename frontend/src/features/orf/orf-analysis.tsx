import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "../../api/client";
import { analyzeOrfs } from "../../api/orf";
import type { OrfPage } from "../../api/orf";
import type { ValidSequence } from "../../api/sequences";
import { resultsUrl, sequence } from "../../navigation";
import { importedId } from "../results/annotations";
import { OrfResults } from "./orf-results";

export function OrfAnalysis({
  record,
  onResult,
}: {
  record: ValidSequence;
  onResult: (page: OrfPage) => void;
}) {
  const [page, setPage] = useState<OrfPage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  async function run(offset: number) {
    if (!record.molecule || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(null);
    const timeout = window.setTimeout(() => controller.abort(), 30_000);
    try {
      const result = await analyzeOrfs(
        record.sequence,
        record.molecule,
        offset,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setPage(result);
        onResult(result);
      }
    } catch (error) {
      if (request.current !== controller) return;
      if (controller.signal.aborted) {
        setError("识别请求超时，请重试。");
      } else if (error instanceof ApiError && error.status === 422) {
        setError(error.message);
      } else {
        setError("暂时无法获取 ORF 结果，请检查后端服务后重试。");
      }
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <>
      <section className="panel grid gap-3" aria-labelledby="orf-title">
        <h2 id="orf-title">ORF 识别</h2>
        <p className="secondary-text">
          {record.molecule === "RNA"
            ? "使用标准遗传密码扫描 RNA 的三个正向阅读框。"
            : "使用标准遗传密码扫描 DNA 的六个阅读框，RNA 的三个正向阅读框。"}
          结果表示潜在编码区。
        </p>
        {record.molecule ? (
          <button
            type="button"
            className="button button-primary"
            disabled={busy}
            onClick={() => void run(0)}
          >
            {busy ? "正在识别…" : "开始识别 ORF"}
          </button>
        ) : (
          <>
            <p>当前序列类型待确认，请先指定 DNA 或 RNA。</p>
            <Link to={sequence.path} className="button button-secondary">
              前往序列分析
            </Link>
          </>
        )}
        {error && (
          <p className="orf-error" role="alert">
            {error}
          </p>
        )}
        {page && (
          <Link
            to={resultsUrl(importedId(record))}
            className="button button-secondary"
          >
            在序列视图查看
          </Link>
        )}
      </section>
      {page && (
        <OrfResults
          page={page}
          busy={busy}
          onPage={(offset) => void run(offset)}
        />
      )}
    </>
  );
}
