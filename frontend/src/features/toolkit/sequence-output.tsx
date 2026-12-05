import { useState } from "react";

export function CopyResult({ value, label = "复制结果" }: { value: string; label?: string }) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("已复制");
    } catch {
      setMessage("无法访问剪贴板，请选中内容后手动复制。");
    }
  }

  return (
    <div className="toolkit-actions">
      <button type="button" className="button button-secondary" disabled={!value} onClick={() => void copy()}>
        {label}
      </button>
      {message && <span role="status" className="secondary-text text-sm">{message}</span>}
    </div>
  );
}

export function SequenceOutput({
  label, value, tone, direction, copyLabel,
}: {
  label: string;
  value: string;
  tone: "DNA" | "RNA" | "protein";
  direction?: string;
  copyLabel?: string;
}) {
  return (
    <div className="grid gap-2 min-w-0">
      <div className="toolkit-output-heading">
        <h3 className="font-semibold">{label}</h3>
        {direction && <span className="secondary-text text-sm">{direction}</span>}
      </div>
      {value ? <code className={`toolkit-sequence toolkit-${tone}`}>{value}</code> : (
        <p className="secondary-text">没有可展示的序列。</p>
      )}
      {copyLabel && <CopyResult value={value} label={copyLabel} />}
    </div>
  );
}
