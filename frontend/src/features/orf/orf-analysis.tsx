import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ApiError } from "../../api/client";
import { analyzeOrfs } from "../../api/orf";
import type { OrfPage } from "../../api/orf";
import {
  analyzePaste,
  type Molecule,
  type ValidSequence,
} from "../../api/sequences";
import { resultsUrl, sequence } from "../../navigation";
import { importedId } from "../results/annotations";
import { OrfResults } from "./orf-results";

type CompletedRun = { record: ValidSequence; page: OrfPage; direct: boolean };

export function OrfAnalysis({
  record,
  onResult,
  onDirectResult,
}: {
  record?: ValidSequence;
  onResult: (record: ValidSequence, page: OrfPage) => void;
  onDirectResult: (record: ValidSequence, page: OrfPage) => ValidSequence;
}) {
  const [text, setText] = useState("");
  const [molecule, setMolecule] = useState<Molecule | "">("");
  const [completed, setCompleted] = useState<CompletedRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const visible =
    completed && (completed.direct || completed.record === record)
      ? completed
      : null;

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  async function run(offset: number, previous?: CompletedRun) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(null);
    if (!previous) setCompleted(null);
    const timeout = window.setTimeout(() => controller.abort(), 30_000);
    try {
      let input = previous?.record ?? record;
      const direct = previous?.direct ?? Boolean(text.trim());
      if (direct && !previous) {
        const batch = await analyzePaste(
          text,
          controller.signal,
          molecule || undefined,
        );
        if (controller.signal.aborted) return;
        if (batch.records.length !== 1) {
          setError("请粘贴单条序列。批量 FASTA 可在序列分析页导入。");
          return;
        }
        const [validated] = batch.records;
        if (validated.status === "invalid") {
          setError(validated.issues[0].message);
          return;
        }
        input =
          batch.input_format === "plain"
            ? { ...validated, name: "ORF 直接输入" }
            : validated;
      }
      if (!input?.molecule) {
        setError(
          input
            ? "序列类型待确认，请指定 DNA 或 RNA。"
            : "请输入 DNA 或 RNA 序列。",
        );
        return;
      }
      const result = await analyzeOrfs(
        input.sequence,
        input.molecule,
        offset,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        if (direct && !previous) input = onDirectResult(input, result);
        else onResult(input, result);
        setCompleted({ record: input, page: result, direct });
      }
    } catch (error) {
      if (request.current !== controller) return;
      if (controller.signal.aborted) {
        setError("识别请求超时，请重试。");
      } else if (error instanceof ApiError && error.status === 413) {
        setError("输入超过单次请求的大小限制，请缩短序列。");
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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(0);
  }

  return (
    <>
      <section className="panel grid gap-3" aria-labelledby="orf-title">
        <h2 id="orf-title">ORF 识别</h2>
        <p className="secondary-text">
          使用标准遗传密码扫描 DNA 的六个阅读框或 RNA 的三个正向阅读框。
          结果表示潜在编码区。
        </p>
        <form className="grid gap-3" onSubmit={submit}>
          <label className="font-semibold" htmlFor="orf-input">
            DNA / RNA 序列
          </label>
          <textarea
            id="orf-input"
            className="orf-input"
            rows={4}
            spellCheck={false}
            value={text}
            disabled={busy}
            aria-describedby="orf-input-help"
            placeholder="粘贴单条 DNA、RNA 或带标题的单条 FASTA"
            onChange={(event) => {
              setText(event.target.value);
              setCompleted(null);
              setError(null);
            }}
          />
          <p id="orf-input-help" className="secondary-text text-sm">
            {record
              ? "留空时分析上方当前序列。"
              : "也可在序列分析页批量导入 FASTA。"}
          </p>
          {text.trim() && (
            <label className="grid gap-1">
              粘贴序列类型
              <select
                className="orf-select"
                value={molecule}
                disabled={busy}
                onChange={(event) => {
                  const value = event.target.value;
                  setMolecule(value === "DNA" || value === "RNA" ? value : "");
                  setCompleted(null);
                  setError(null);
                }}
              >
                <option value="">自动识别</option>
                <option value="DNA">DNA</option>
                <option value="RNA">RNA</option>
              </select>
            </label>
          )}
          <button
            type="submit"
            className="button button-primary"
            disabled={busy}
          >
            {busy ? "正在识别…" : "开始识别 ORF"}
          </button>
        </form>
        {(!record || !record.molecule) && (
          <Link to={sequence.path} className="button button-secondary">
            {record ? "确认导入序列类型" : "上传 FASTA 文件"}
          </Link>
        )}
        {error && (
          <p className="orf-error" role="alert">
            {error}
          </p>
        )}
        {visible && (
          <Link
            to={resultsUrl(importedId(visible.record))}
            className="button button-secondary"
          >
            在序列视图查看
          </Link>
        )}
      </section>
      {visible && (
        <OrfResults
          page={visible.page}
          busy={busy}
          onPage={(offset) => void run(offset, visible)}
        />
      )}
    </>
  );
}
