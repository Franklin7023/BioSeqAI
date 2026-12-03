import { useEffect, useRef, useState } from "react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { ApiError } from "../api/client";
import { analyzeFasta, analyzePaste } from "../api/sequences";
import type { Molecule, ValidSequence } from "../api/sequences";
import { PageHeading } from "../components/page-heading";
import { RecordList } from "../features/sequence-analysis/record-list";
import { SequenceStatistics } from "../features/sequence-analysis/sequence-statistics";
import type { SequenceSession } from "../features/sequence-analysis/session";
import "../features/sequence-analysis/sequence-analysis.css";

const example = ">示例 DNA\nACGTTNNRY\n>示例 RNA\nACGUU";
const inputErrors = new Set([
  "EMPTY_INPUT",
  "INVALID_FASTA",
  "INVALID_ENCODING",
  "TOO_MANY_RECORDS",
]);

function analysisError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 413)
      return "输入内容超过单次请求大小限制，请减小文件或拆分批次。";
    if (inputErrors.has(error.code)) return error.message;
    return "后端未返回可用的分析结果，请重试。";
  }
  return "暂时无法连接后端，请检查服务后重试。";
}

type SequenceAnalysisProps = {
  session: SequenceSession | null;
  onSessionChange: Dispatch<SetStateAction<SequenceSession | null>>;
};

export function SequenceAnalysis({
  session,
  onSessionChange,
}: SequenceAnalysisProps) {
  const [mode, setMode] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const selected = session?.batch.records.find(
    (record) => record.index === session.selectedIndex,
  );

  useEffect(() => {
    return () => {
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, []);

  async function runAnalysis(work: (signal: AbortSignal) => Promise<void>) {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    setError(null);
    const timeout = window.setTimeout(() => controller.abort(), 30_000);
    try {
      await work(controller.signal);
    } catch (error) {
      if (inFlight.current === controller) {
        setError(
          controller.signal.aborted
            ? "分析请求超时，请重试。"
            : analysisError(error),
        );
      }
    } finally {
      window.clearTimeout(timeout);
      if (inFlight.current === controller) {
        inFlight.current = null;
        setBusy(false);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "upload" && !file) return;
    const upload = mode === "upload" ? file : null;
    void runAnalysis(async (signal) => {
      const batch = upload
        ? await analyzeFasta(upload, signal)
        : await analyzePaste(text, signal);
      if (signal.aborted) return;
      const initial =
        batch.records.find((record) => record.status === "valid") ??
        batch.records[0];
      onSessionChange({
        batch,
        source: upload?.name ?? "粘贴输入",
        selectedIndex: initial.index,
      });
    });
  }

  function chooseFiles(files: FileList | null) {
    if (busy || !files?.length) return;
    if (files.length > 1) {
      setError("每次请选择一个 FASTA 文件。一个文件可包含多条记录。");
      return;
    }
    setError(null);
    setFile(files[0]);
  }

  function selectRecord(index: number) {
    onSessionChange(
      (current) => current && { ...current, selectedIndex: index },
    );
  }

  function chooseMolecule(record: ValidSequence, molecule: Molecule) {
    void runAnalysis(async (signal) => {
      const batch = await analyzePaste(record.sequence, signal, molecule);
      if (signal.aborted) return;
      const result = batch.records[0];
      if (result.status !== "valid") {
        setError(result.issues[0].message);
        return;
      }
      onSessionChange(
        (current) =>
          current && {
            ...current,
            batch: {
              ...current.batch,
              records: current.batch.records.map((entry) =>
                entry.index === record.index
                  ? { ...result, index: record.index, name: record.name }
                  : entry,
              ),
            },
          },
      );
    });
  }

  return (
    <div className="grid gap-6">
      <PageHeading
        title="序列分析"
        description="粘贴序列或上传 FASTA，逐条校验并查看碱基组成。"
      />
      <div className="sequence-layout">
        <section
          className="panel grid gap-4"
          aria-labelledby="sequence-input-heading"
        >
          <h2 id="sequence-input-heading">序列输入</h2>
          <div className="sequence-mode" role="group" aria-label="输入方式">
            <button
              type="button"
              disabled={busy}
              aria-pressed={mode === "paste"}
              onClick={() => {
                setMode("paste");
                setError(null);
              }}
            >
              粘贴序列
            </button>
            <button
              type="button"
              disabled={busy}
              aria-pressed={mode === "upload"}
              onClick={() => {
                setMode("upload");
                setError(null);
              }}
            >
              上传 FASTA
            </button>
          </div>
          <form className="grid gap-3" onSubmit={submit} aria-busy={busy}>
            {mode === "paste" ? (
              <>
                <label className="font-semibold" htmlFor="sequence-text">
                  DNA / RNA 序列
                </label>
                <textarea
                  id="sequence-text"
                  className="sequence-text"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  disabled={busy}
                  placeholder="例如 ACGTT 或包含 > 标题的 FASTA"
                  aria-describedby="sequence-help"
                />
                <p id="sequence-help" className="secondary-text text-sm">
                  支持单条纯序列和多条 FASTA。字母大小写、空格和换行会统一处理。
                </p>
              </>
            ) : (
              <div
                className="sequence-drop"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  chooseFiles(event.dataTransfer.files);
                }}
              >
                <h3 className="font-semibold">拖入 FASTA 文件</h3>
                <p id="fasta-help" className="secondary-text text-sm">
                  支持 .fa、.fasta、.fna、.fas，文件可包含多条记录。
                </p>
                <input
                  id="fasta-file"
                  ref={fileInput}
                  hidden
                  type="file"
                  accept=".fa,.fasta,.fna,.fas"
                  disabled={busy}
                  onChange={(event) => {
                    chooseFiles(event.currentTarget.files);
                    event.currentTarget.value = "";
                  }}
                />
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={busy}
                  aria-describedby="fasta-help"
                  onClick={() => fileInput.current?.click()}
                >
                  选择 FASTA 文件
                </button>
                <p className="sequence-wrap text-sm" role="status">
                  {file ? `已选择 ${file.name}` : "尚未选择文件"}
                </p>
              </div>
            )}
            <div className="sequence-actions">
              <button
                type="submit"
                className="button button-primary"
                disabled={busy || (mode === "upload" && !file)}
              >
                {busy ? "正在分析…" : "开始分析"}
              </button>
              {mode === "paste" && (
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={busy}
                  onClick={() => {
                    setText(example);
                    setError(null);
                  }}
                >
                  载入示例
                </button>
              )}
            </div>
          </form>
          {error && (
            <p className="sequence-alert" role="alert">
              {error}
              {session && "已保留上次完成的结果。"}
            </p>
          )}
        </section>
        <RecordList session={session} busy={busy} onSelect={selectRecord} />
      </div>
      {selected?.status === "valid" && (
        <SequenceStatistics
          record={selected}
          busy={busy}
          onMoleculeSelected={(molecule) => chooseMolecule(selected, molecule)}
        />
      )}
    </div>
  );
}
