import { Link } from "react-router";
import type { SplicePrediction } from "../../api/splicing";
import { resultsUrl } from "../../navigation";
import { referenceId } from "../results/annotations";

const kindLabels = { donor: "5′ 供体", acceptor: "3′ 受体" };
const percent = new Intl.NumberFormat("zh-CN", {
  style: "percent",
  maximumFractionDigits: 2,
});

export function SpliceResults({ result }: { result: SplicePrediction }) {
  const donorCount = result.sites.filter(
    (site) => site.kind === "donor",
  ).length;
  const byOffset = new Map(result.sites.map((site) => [site.offset, site]));
  const rowWidth = 60;
  const rows = result.sequence.match(/.{1,60}/g) ?? [];
  return (
    <section
      className="panel grid gap-3"
      aria-labelledby="splice-results"
      aria-live="polite"
    >
      <h2 id="splice-results">剪接位点结果</h2>
      <p className="secondary-text">
        {result.assembly} · {result.chromosome}:{result.start + 1}–{result.end}{" "}
        · {result.strand} 链 · {result.molecule}
      </p>
      <p className="flex flex-wrap gap-2" aria-label="图例">
        <span className="splice-legend splice-donor">
          5′ 供体 · {donorCount}
        </span>
        <span className="splice-legend splice-acceptor">
          3′ 受体 · {result.sites.length - donorCount}
        </span>
      </p>
      <p className="secondary-text">
        按所选链的 5′ → 3′
        方向显示。供体标记上游外显子的最后一位，受体标记下游外显子的第一位。
      </p>
      <div
        className="splice-sequence"
        tabIndex={0}
        aria-label="带剪接位点标记的序列"
      >
        {rows.map((row, index) => (
          <div className="splice-sequence-row" key={index}>
            <span>{index * rowWidth + 1}</span>
            <code>
              {Array.from(row, (base, indexInRow) => {
                const offset = index * rowWidth + indexInRow;
                const site = byOffset.get(offset);
                return site ? (
                  <mark
                    key={offset}
                    className={`splice-${site.kind}`}
                    title={`${kindLabels[site.kind]} · 基因组 ${site.position + 1} · ${percent.format(site.score)}`}
                  >
                    {base}
                  </mark>
                ) : (
                  base
                );
              })}
            </code>
          </div>
        ))}
      </div>
      {result.sites.length === 0 ? (
        <p>
          当前区间没有达到 {percent.format(result.threshold)} 阈值的候选位点。
        </p>
      ) : (
        <div className="splice-table">
          <table>
            <thead>
              <tr>
                <th>类型</th>
                <th>区间内位置</th>
                <th>GRCh38 位置</th>
                <th>模型分数</th>
              </tr>
            </thead>
            <tbody>
              {result.sites.map((site) => (
                <tr key={`${site.offset}-${site.kind}`}>
                  <td>{kindLabels[site.kind]}</td>
                  <td>{site.offset + 1}</td>
                  <td>{site.position + 1}</td>
                  <td>{percent.format(site.score)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="secondary-text">
        {result.model}（{result.revision.slice(0, 7)}） · 仅展示达到{" "}
        {percent.format(result.threshold)} 阈值的候选位点。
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
