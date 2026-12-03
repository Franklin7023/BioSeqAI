import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import type { ValidSequence } from "../../api/sequences";
import {
  getSpliceStatus,
  predictSpliceSites,
  type SplicePrediction,
  type SpliceStatus,
} from "../../api/splicing";
import { SpliceResults } from "./splice-results";
import "./splicing.css";

const statusLabels: Record<SpliceStatus["model_state"], string> = {
  ready: "模型已加载",
  configured: "模型已配置，首次预测时加载",
  missing_dependencies: "模型不可用，缺少受支持的 OpenSpliceAI 推理依赖",
  missing_artifacts: "模型不可用，五个权重文件尚未配置齐全",
  load_failed: "模型不可用，权重加载失败",
};

const predictionErrors: Record<string, string> = {
  SPLICE_MODEL_UNAVAILABLE: "剪接模型当前不可用，请检查权重和推理环境。",
  SPLICE_REFERENCE_UNAVAILABLE: "参考染色体文件缺失、损坏或无法读取。",
};

export function SpliceAnalysis({
  record,
  onResult,
}: {
  record?: ValidSequence;
  onResult: (result: SplicePrediction) => void;
}) {
  const [status, setStatus] = useState<SpliceStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [chromosome, setChromosome] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [strand, setStrand] = useState<"+" | "-">("+");
  const [molecule, setMolecule] = useState<"DNA" | "RNA">("DNA");
  const [sequence, setSequence] = useState("");
  const [result, setResult] = useState<SplicePrediction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    let current = true;
    void getSpliceStatus(controller.signal)
      .then((value) => {
        if (!current) return;
        setStatus(value);
        setChromosome((selected) =>
          value.chromosomes.includes(selected)
            ? selected
            : (value.chromosomes[0] ?? ""),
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
    Boolean(chromosome) &&
    (status?.model_state === "configured" || status?.model_state === "ready");
  const importable =
    record?.molecule && status && record.sequence.length <= status.max_window;

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!status || !canPredict || activeRequest.current) return;
    const left = Number(start);
    const right = Number(end);
    if (
      !Number.isInteger(left) ||
      !Number.isInteger(right) ||
      left < 1 ||
      right < left
    ) {
      setError("请输入有效的 1 基闭区间，终止位置须大于或等于起始位置。");
      return;
    }
    if (right - left + 1 > status.max_window) {
      setError(`待预测区间最多 ${status.max_window} nt。`);
      return;
    }
    const controller = new AbortController();
    activeRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 90_000);
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const value = await predictSpliceSites(
        {
          chromosome,
          start: left - 1,
          end: right,
          strand,
          molecule,
          sequence: sequence.trim() || undefined,
        },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setResult(value);
        onResult(value);
        setStatus(
          (previous) => previous && { ...previous, model_state: "ready" },
        );
      }
    } catch (failure) {
      if (controller.signal.aborted) {
        setError("预测请求超时，请重试。");
      } else if (failure instanceof ApiError) {
        setError(
          predictionErrors[failure.code] ??
            (failure.status === 422
              ? failure.message
              : "剪接预测服务暂时不可用，请重试。"),
        );
        if (failure.code === "SPLICE_MODEL_UNAVAILABLE") {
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
      <section className="panel grid gap-3" aria-labelledby="splice-heading">
        <h2 id="splice-heading">剪接位点预测</h2>
        <p className="secondary-text">
          适用于人类 GRCh38 基因组 DNA 和保留内含子的前体
          RNA。请填写参考基因组的 1 基闭区间，起止位置始终按从小到大填写。
        </p>
        <p role="status" className="secondary-text">
          {statusFailed
            ? "无法读取模型状态"
            : status
              ? statusLabels[status.model_state]
              : "正在读取模型状态…"}
          {status &&
            !status.chromosomes.length &&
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
        <form className="grid gap-3" onSubmit={(event) => void run(event)}>
          <fieldset disabled={busy || !canPredict} className="splice-fields">
            <label>
              染色体
              <select
                value={chromosome}
                required
                onChange={(event) => setChromosome(event.target.value)}
              >
                {!chromosome && <option value="">未配置</option>}
                {status?.chromosomes.map((item) => (
                  <option key={item} value={item}>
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
                max={250000000}
                step={1}
                value={start}
                required
                onChange={(event) => setStart(event.target.value)}
              />
            </label>
            <label>
              终止位置（包含）
              <input
                type="number"
                min={1}
                max={250000000}
                step={1}
                value={end}
                required
                onChange={(event) => setEnd(event.target.value)}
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
            <label>
              序列类型
              <select
                value={molecule}
                onChange={(event) =>
                  setMolecule(event.target.value === "RNA" ? "RNA" : "DNA")
                }
              >
                <option value="DNA">DNA</option>
                <option value="RNA">前体 RNA</option>
              </select>
            </label>
            <label className="splice-sequence-field">
              参考序列（可选）
              <textarea
                rows={3}
                maxLength={10240}
                spellCheck={false}
                value={sequence}
                onChange={(event) => setSequence(event.target.value)}
                placeholder="留空时读取参考基因组。粘贴时，请填写所选链的区间序列（5′ → 3′）。"
              />
            </label>
            {importable && (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  setSequence(record.sequence);
                  setMolecule(record.molecule ?? "DNA");
                }}
              >
                使用已导入序列
              </button>
            )}
          </fieldset>
          <button
            type="submit"
            className="button button-primary"
            disabled={busy || !canPredict}
          >
            {busy ? "正在预测…" : "预测剪接位点"}
          </button>
          {error && (
            <p role="alert" className="splice-error">
              {error}
            </p>
          )}
        </form>
      </section>
      {result && <SpliceResults result={result} />}
    </>
  );
}
