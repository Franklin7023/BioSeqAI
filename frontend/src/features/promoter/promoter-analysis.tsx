import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";
import { ApiError } from "../../api/client";
import {
  getPromoterStatus,
  predictPromoter,
  type PromoterPrediction,
  type PromoterStatus,
} from "../../api/promoters";
import type { ValidSequence } from "../../api/sequences";
import { resultsUrl } from "../../navigation";
import { referenceId } from "../results/annotations";
import "./promoter.css";

const stateLabels: Record<PromoterStatus["model_state"], string> = {
  ready: "模型已加载",
  configured: "模型已配置，首次分析时加载",
  missing_artifacts: "模型不可用，本地模型文件不完整",
  missing_dependencies: "模型不可用，缺少推理依赖",
  load_failed: "模型不可用，加载失败，请检查后端日志并重启",
};

const predictionErrors: Record<string, string> = {
  PROMOTER_MODEL_UNAVAILABLE: "启动子模型当前不可用，请检查后端配置和日志。",
  PROMOTER_REFERENCE_UNAVAILABLE: "参考染色体文件缺失、损坏或无法读取。",
  PROMOTER_OUT_OF_RANGE: "300 bp 窗口超出了染色体范围。",
  PROMOTER_AMBIGUOUS: "该参考窗口含有未知碱基，请选择其他坐标。",
};
const percent = new Intl.NumberFormat("zh-CN", {
  style: "percent",
  maximumFractionDigits: 2,
});

export function PromoterAnalysis({
  record,
  onResult,
}: {
  record?: ValidSequence;
  onResult: (result: PromoterPrediction) => void;
}) {
  const [status, setStatus] = useState<PromoterStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [chromosome, setChromosome] = useState("");
  const [start, setStart] = useState("");
  const [strand, setStrand] = useState<"+" | "-">("+");
  const [sequence, setSequence] = useState("");
  const [result, setResult] = useState<PromoterPrediction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    let current = true;
    void getPromoterStatus(controller.signal)
      .then((data) => {
        if (!current) return;
        setStatus(data);
        setChromosome((value) =>
          data.chromosomes.includes(value)
            ? value
            : (data.chromosomes[0] ?? ""),
        );
      })
      .catch(() => {
        if (current) setStatusFailed(true);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      current = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [statusAttempt]);

  useEffect(() => () => activeRequest.current?.abort(), []);

  const canPredict =
    !statusFailed &&
    (status?.model_state === "configured" || status?.model_state === "ready") &&
    Boolean(chromosome);
  const importable =
    record?.molecule === "DNA" && record.sequence.length === 300;
  const normalized = sequence.replace(/[ \t\r\n]/g, "");

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPredict || activeRequest.current) return;
    if (normalized.length && !/^[ACGTacgt]+$/.test(normalized)) {
      setError("启动子输入仅接受 A、C、G、T，空格和换行可忽略。");
      return;
    }
    if (normalized.length && normalized.length !== 300) {
      setError(`请粘贴 300 bp DNA，当前为 ${normalized.length} bp。`);
      return;
    }
    const startOneBased = Number(start);
    if (!Number.isInteger(startOneBased) || startOneBased < 1) {
      setError("请输入正整数起始坐标。");
      return;
    }
    const controller = new AbortController();
    activeRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 90_000);
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const prediction = await predictPromoter(
        {
          chromosome,
          start: startOneBased - 1,
          strand,
          sequence: normalized.toUpperCase() || undefined,
        },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setResult(prediction);
        onResult(prediction);
        setStatus((state) => state && { ...state, model_state: "ready" });
      }
    } catch (failure) {
      if (controller.signal.aborted) {
        setError("预测请求超时，请重试。");
      } else if (failure instanceof ApiError) {
        setError(
          predictionErrors[failure.code] ??
            (failure.status === 422
              ? failure.message
              : "预测服务暂时不可用，请重试。"),
        );
        if (failure.code === "PROMOTER_MODEL_UNAVAILABLE") {
          setStatusAttempt((attempt) => attempt + 1);
        }
      } else {
        setError("无法连接预测服务，请检查后端后重试。");
      }
    } finally {
      window.clearTimeout(timeout);
      activeRequest.current = null;
      setBusy(false);
    }
  }

  return (
    <>
      <section className="panel grid gap-4" aria-labelledby="promoter-heading">
        <div className="grid gap-2">
          <h2 id="promoter-heading">DNA 启动子识别</h2>
          <p className="secondary-text">
            适用于人类 GRCh38 的 300 bp 参考窗口。页面使用 1
            基闭区间，起始位置始终填写区间左端。
          </p>
          <p role="status" className="secondary-text">
            {statusFailed
              ? "无法读取模型状态"
              : status
                ? stateLabels[status.model_state]
                : "正在读取模型状态…"}
            {status &&
              status.chromosomes.length === 0 &&
              " · 未配置 GRCh38 参考染色体"}
          </p>
          {statusFailed && (
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setStatusFailed(false);
                setStatusAttempt((attempt) => attempt + 1);
              }}
            >
              重新检查
            </button>
          )}
        </div>
        <form className="grid gap-3" onSubmit={(event) => void run(event)}>
          <div className="grid gap-2">
            <label htmlFor="promoter-input" className="font-semibold">
              直接输入 DNA 序列
            </label>
            <textarea
              id="promoter-input"
              className="promoter-input"
              rows={4}
              maxLength={2048}
              spellCheck={false}
              value={sequence}
              disabled={busy}
              aria-describedby="promoter-input-help"
              onChange={(event) => {
                setSequence(event.target.value);
                setError("");
                setResult(null);
              }}
              placeholder="粘贴所选链的 300 bp DNA"
            />
            <p id="promoter-input-help" className="secondary-text text-sm">
              {normalized.length} / 300 bp。输入须与下方 GRCh38 坐标及链向一致。
              留空时从本地参考基因组读取。
            </p>
            {importable && (
              <button
                type="button"
                className="button button-secondary"
                disabled={busy}
                onClick={() => {
                  setSequence(record.sequence);
                  setError("");
                  setResult(null);
                }}
              >
                使用已导入的 DNA
              </button>
            )}
          </div>
          <fieldset disabled={busy || !canPredict} className="promoter-fields">
            <label>
              染色体
              <select
                value={chromosome}
                onChange={(event) => setChromosome(event.target.value)}
                required
              >
                {!chromosome && <option value="">未配置</option>}
                {status?.chromosomes.map((item) => (
                  <option value={item} key={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label>
              起始位置（1 基）
              <input
                type="number"
                min={1}
                max={250000001}
                step={1}
                value={start}
                required
                onChange={(event) => setStart(event.target.value)}
              />
            </label>
            <label>
              链向
              <select
                value={strand}
                onChange={(event) =>
                  setStrand(event.target.value === "-" ? "-" : "+")
                }
              >
                <option value="+">+ 正链</option>
                <option value="-">− 负链</option>
              </select>
            </label>
          </fieldset>
          <button
            type="submit"
            className="button button-primary"
            disabled={busy || !canPredict}
          >
            {busy ? "正在预测…" : "预测启动子"}
          </button>
          {error && (
            <p className="promoter-error" role="alert">
              {error}
            </p>
          )}
        </form>
      </section>
      {result && <PromoterResult result={result} />}
    </>
  );
}

function PromoterResult({ result }: { result: PromoterPrediction }) {
  const candidate = result.classification === "candidate";
  const start = result.start + 1;
  return (
    <section
      className="panel grid gap-3"
      aria-labelledby="promoter-result"
      aria-live="polite"
    >
      <h2 id="promoter-result">窗口分类结果</h2>
      <p className="promoter-score">
        {candidate ? "启动子候选窗口" : "低于候选阈值"} ·{" "}
        {percent.format(result.promoter_probability)}
      </p>
      <p className="secondary-text">
        {result.assembly} · {result.chromosome}:{start}–{result.end} ·{" "}
        {result.strand} 链
      </p>
      <figure
        className={
          candidate ? "promoter-window is-candidate" : "promoter-window"
        }
      >
        <figcaption>
          {candidate ? "候选窗口" : "输入窗口"} · 按所选链的 5′ → 3′ 方向展示
        </figcaption>
        <code>{result.sequence}</code>
      </figure>
      <p className="secondary-text">
        {result.model}（{result.revision.slice(0, 7)}） · 候选阈值{" "}
        {percent.format(result.threshold)}。
        分数为窗口级模型输出，尚未在本项目中校准。高亮范围为整个输入窗口。
      </p>
      <Link
        to={resultsUrl(referenceId(result))}
        className="button button-secondary"
      >
        在序列视图查看
      </Link>
    </section>
  );
}
