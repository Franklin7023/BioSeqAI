import type { TranslationResult } from "../../api/toolkit";
import { SequenceOutput } from "./sequence-output";

const codonLabels = { start: "起始", sense: "", stop: "终止", unknown: "待确定" };

export function TranslationOutput({ data, busy, onPage }: {
  data: TranslationResult;
  busy: boolean;
  onPage: (offset: number) => void;
}) {
  const end = data.offset + data.codons.length;
  return (
    <>
      <p className="secondary-text">
        {data.strand && (data.strand === "coding" ? "编码链 · " : "模板链 · ")}
        Frame {data.frame} · 跳过前 {data.skipped_bases} 个碱基
      </p>
      <SequenceOutput label={`原始 ${data.molecule} 序列`} value={data.original}
        tone={data.molecule} direction="5′ → 3′" />
      {data.strand && (
        <SequenceOutput label="RNA 转录产物" value={data.rna} tone="RNA" direction="5′ → 3′" copyLabel="复制 RNA" />
      )}
      <SequenceOutput label="氨基酸序列" value={data.protein} tone="protein" direction="N → C" copyLabel="复制氨基酸序列" />
      {data.trailing_bases && (
        <p className="secondary-text">末尾不足一个密码子，已跳过 <code>{data.trailing_bases}</code>。</p>
      )}
      <div className="grid gap-2 min-w-0">
        <h3 className="font-semibold">密码子与氨基酸</h3>
        <p className="secondary-text text-sm">
          按标准遗传密码表逐组翻译。AUG 标记为可能的起始，* 表示终止，X 表示无法确定。
          翻译结果可能包含终止后的密码子或蛋白质片段。
        </p>
        {data.codons.length ? (
          <div className="toolkit-table-scroll" role="region" aria-label="密码子与氨基酸" tabIndex={0}>
            <table className="toolkit-table" aria-label="密码子与氨基酸">
              <thead><tr><th scope="col">RNA 位置</th><th scope="col">密码子</th>
                <th scope="col">氨基酸</th><th scope="col">标记</th></tr></thead>
              <tbody>
                {data.codons.map(({ position, codon, amino_acid: amino }) => (
                  <tr key={position}>
                    <td>{position.toLocaleString()}</td><td><code>{codon}</code></td>
                    <td>{amino.abbreviation} ({amino.symbol}) · {amino.name}</td>
                    <td><span className={`toolkit-codon-${amino.kind}`}>{codonLabels[amino.kind]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="secondary-text">当前阅读框没有完整密码子。</p>}
        {data.total_codons > data.limit && (
          <div className="toolkit-actions">
            <button type="button" className="button button-secondary" disabled={busy || !data.offset}
              onClick={() => onPage(Math.max(0, data.offset - data.limit))}>上一页</button>
            <span className="secondary-text text-sm">{data.offset + 1}–{end} / {data.total_codons}</span>
            <button type="button" className="button button-secondary" disabled={busy || end >= data.total_codons}
              onClick={() => onPage(end)}>下一页</button>
          </div>
        )}
      </div>
    </>
  );
}
