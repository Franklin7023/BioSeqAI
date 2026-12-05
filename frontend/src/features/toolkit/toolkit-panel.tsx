import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import type { Molecule } from "../../api/sequences";
import { runToolkit, type ReadingFrame, type StrandType, type ToolkitResult, type ToolkitTool } from "../../api/toolkit";
import { CodonUsageOutput } from "./codon-usage-output";
import { SequenceOutput } from "./sequence-output";
import { TranslationOutput } from "./translation-output";
import "./toolkit.css";

const help: Record<ToolkitTool, string> = {
  "reverse-complement": "按 DNA 或 RNA 配对规则生成互补和反向互补序列。",
  translate: "选择链类型和阅读框，查看转录产物和翻译结果。",
  "codon-usage": "按指定阅读框统计完整密码子的出现次数和使用频率。",
};

export function ToolkitPanel({ tool, label }: { tool: ToolkitTool; label: string }) {
  const [sequence, setSequence] = useState("");
  const [molecule, setMolecule] = useState<Molecule | "">("");
  const [frame, setFrame] = useState<ReadingFrame>(1);
  const [strand, setStrand] = useState<StrandType>("coding");
  const [result, setResult] = useState<ToolkitResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => {
    const controller = pending.current;
    pending.current = null;
    controller?.abort();
  }, []);

  function clearResult() {
    setResult(null);
    setError("");
  }

  async function calculate(offset = 0) {
    if (pending.current) return;
    setError("");
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    const timeout = window.setTimeout(() => controller.abort(), 30_000);
    try {
      const value = await runToolkit(tool, { sequence, molecule: molecule || undefined, frame, strand, offset }, controller.signal);
      if (pending.current === controller && !controller.signal.aborted) setResult(value);
    } catch (failure) {
      if (pending.current !== controller) return;
      if (controller.signal.aborted) setError("计算请求超时，请重试。");
      else if (failure instanceof ApiError && failure.status === 422) setError(failure.message);
      else if (failure instanceof ApiError && failure.status === 413) setError("输入超过请求大小限制。");
      else setError("无法获取计算结果，请检查后端服务后重试。");
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResult();
    void calculate();
  }

  return (
    <div className="toolkit-grid">
      <section className="panel grid gap-4 min-w-0" aria-labelledby="toolkit-tool">
        <header className="grid gap-1">
          <h2 id="toolkit-tool">{label}</h2>
          <p className="secondary-text">{help[tool]}</p>
        </header>
        <form className="grid gap-4" aria-busy={busy} onSubmit={submit}>
          <label className="toolkit-field font-semibold" htmlFor="toolkit-input">
            输入序列
            <textarea id="toolkit-input" rows={6} spellCheck={false} value={sequence} disabled={busy}
              placeholder="粘贴单条 DNA 或 RNA 序列"
              onChange={(event) => {
                setSequence(event.target.value);
                clearResult();
              }} />
          </label>
          <label className="toolkit-field">
            序列类型
            <select value={molecule} disabled={busy} onChange={(event) => {
              const value = event.target.value;
              setMolecule(value === "DNA" || value === "RNA" ? value : "");
              clearResult();
            }}>
              <option value="">自动识别</option>
              <option value="DNA">DNA</option>
              <option value="RNA">RNA</option>
            </select>
          </label>
          {tool === "translate" && molecule !== "RNA" && (
            <label className="toolkit-field">
              DNA 链类型
              <select value={strand} disabled={busy} onChange={(event) => {
                setStrand(event.target.value === "template" ? "template" : "coding");
                clearResult();
              }}>
                <option value="coding">编码链（5′ → 3′）</option>
                <option value="template">模板链（5′ → 3′）</option>
              </select>
            </label>
          )}
          {tool !== "reverse-complement" && (
            <label className="toolkit-field">
              阅读框
              <select value={frame} disabled={busy} onChange={(event) => {
                setFrame(Number(event.target.value) as ReadingFrame);
                clearResult();
              }}>
                <option value={1}>Frame 1</option>
                <option value={2}>Frame 2</option>
                <option value={3}>Frame 3</option>
              </select>
            </label>
          )}
          <div className="toolkit-actions">
            <button className="button button-primary" type="submit" disabled={busy}>
              {busy ? "正在计算…" : "开始分析"}
            </button>
            <button className="button button-secondary" type="button" disabled={busy}
              onClick={() => {
                setSequence("");
                clearResult();
              }}>
              清空输入
            </button>
          </div>
        </form>
        {error && <p className="toolkit-error" role="alert">{error}</p>}
      </section>
      <section className="panel grid gap-4 min-w-0" aria-labelledby="toolkit-result">
        <h2 id="toolkit-result">计算结果</h2>
        {busy && <p role="status" className="secondary-text">正在处理输入序列…</p>}
        {!busy && !result && <p className="secondary-text">输入序列后点击「开始分析」。</p>}
        {result && <p role="status" className="toolkit-success">分析完成 · {result.data.molecule}</p>}
        {result?.tool === "reverse-complement" && (
          <>
            <SequenceOutput label="原始序列" value={result.data.original} tone={result.data.molecule} direction="5′ → 3′" />
            <SequenceOutput label="互补序列" value={result.data.complement} tone={result.data.molecule} direction="3′ → 5′" />
            <SequenceOutput label="反向互补序列" value={result.data.reverse_complement} tone={result.data.molecule}
              direction="5′ → 3′" copyLabel="复制反向互补序列" />
          </>
        )}
        {result?.tool === "translate" && (
          <TranslationOutput data={result.data} busy={busy} onPage={(offset) => void calculate(offset)} />
        )}
        {result?.tool === "codon-usage" && <CodonUsageOutput data={result.data} />}
      </section>
    </div>
  );
}
