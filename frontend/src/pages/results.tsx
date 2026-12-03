import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "../api/client";
import { analyzeOrfs, type OrfPage } from "../api/orf";
import type { ValidSequence } from "../api/sequences";
import { PageHeading } from "../components/page-heading";
import {
  collectFeatures,
  importedId,
  orfProgress,
  sequenceSources,
  type OrfPages,
  type ReferenceResult,
  type SequenceSource,
} from "../features/results/annotations";
import { SequenceViewer } from "../features/results/sequence-viewer";
import type { SequenceSession } from "../features/sequence-analysis/session";
import { features, results, sequence } from "../navigation";
import "../features/results/results.css";

const emptyPages: OrfPages = {};

type ResultsProps = {
  session: SequenceSession | null;
  referenceResults: ReferenceResult[];
  referenceOrfs: Record<string, OrfPages>;
  onImportedOrfs: (record: ValidSequence, page: OrfPage) => void;
  onReferenceOrfs: (id: string, page: OrfPage) => void;
};

export function Results({
  session,
  referenceResults,
  referenceOrfs,
  onImportedOrfs,
  onReferenceOrfs,
}: ResultsProps) {
  const [params, setParams] = useSearchParams();
  const records =
    session?.batch.records.filter((item) => item.status === "valid") ?? [];
  const selectedRecord = records.find(
    (record) => record.index === session?.selectedIndex,
  );
  const sources = sequenceSources(records, referenceResults);
  const preferred =
    params.get("source") ??
    (selectedRecord ? importedId(selectedRecord) : null);
  const active = sources.find((item) => item.id === preferred) ?? sources[0];
  const run =
    active?.type === "imported"
      ? session?.orfRuns?.[active.record.index]
      : undefined;
  const pages =
    active?.type === "reference"
      ? (referenceOrfs[active.id] ?? emptyPages)
      : active?.type === "imported" && run && run.record === active.record
        ? run.pages
        : emptyPages;

  return (
    <div className="grid gap-6">
      <PageHeading title={results.label} description={results.summary} />
      {!active ? (
        <section className="panel grid gap-3">
          <h2>尚无可浏览的序列</h2>
          <p className="secondary-text">
            导入 DNA / RNA，或完成人类参考窗口预测以添加序列。
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to={sequence.path} className="button button-primary">
              导入序列
            </Link>
            <Link
              to={`${features.path}?method=splice`}
              className="button button-secondary"
            >
              分析参考窗口
            </Link>
          </div>
        </section>
      ) : (
        <>
          <section className="panel results-source">
            <label htmlFor="results-source">当前序列</label>
            <select
              id="results-source"
              value={active.id}
              onChange={(event) =>
                setParams({ source: event.target.value }, { replace: true })
              }
            >
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label}
                </option>
              ))}
            </select>
            <span className="secondary-text">
              {active.molecule ?? "类型待确认"} ·{" "}
              {active.sequence.length.toLocaleString("zh-CN")} nt
            </span>
          </section>
          <ResultWorkspace
            key={active.id}
            source={active}
            results={referenceResults}
            pages={pages}
            onPage={(page) =>
              active.type === "reference"
                ? onReferenceOrfs(active.id, page)
                : onImportedOrfs(active.record, page)
            }
          />
        </>
      )}
    </div>
  );
}

function ResultWorkspace({
  source,
  results,
  pages,
  onPage,
}: {
  source: SequenceSource;
  results: ReferenceResult[];
  pages: OrfPages;
  onPage: (page: OrfPage) => void;
}) {
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const progress = orfProgress(pages);
  const annotations = collectFeatures(source, results, pages);

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  async function loadOrfs() {
    if (!source.molecule || request.current || progress.next === null) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 30_000);
    setBusy(true);
    setError("");
    try {
      const page = await analyzeOrfs(
        source.sequence,
        source.molecule,
        progress.next,
        controller.signal,
      );
      if (!controller.signal.aborted) onPage(page);
    } catch (failure) {
      if (request.current === controller) {
        setError(
          controller.signal.aborted
            ? "ORF 请求超时，请重试。"
            : failure instanceof ApiError && failure.status === 422
              ? failure.message
              : "暂时无法载入 ORF，请检查服务后重试。",
        );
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
    <SequenceViewer
      source={source}
      annotations={annotations}
      orfCount={progress.total ?? 0}
      controls={
        <div className="results-actions">
          {source.molecule && progress.next !== null && (
            <button
              className="button button-secondary"
              type="button"
              disabled={busy}
              onClick={() => void loadOrfs()}
            >
              {busy
                ? "正在识别…"
                : progress.total === null
                  ? "识别当前序列 ORF"
                  : "载入更多 ORF"}
            </button>
          )}
          {!source.molecule && (
            <Link to={sequence.path} className="button button-secondary">
              确认序列类型
            </Link>
          )}
          {progress.total !== null && (
            <span className="secondary-text" role="status">
              已载入 {progress.count} / {progress.total} 个 ORF
            </span>
          )}
          {error && (
            <span role="alert" className="results-error">
              {error}
            </span>
          )}
        </div>
      }
    />
  );
}
