import type { CodonUsageResult } from "../../api/toolkit";
import { CopyResult } from "./sequence-output";

const numbers = new Intl.NumberFormat("zh-CN");
const percents = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 2 });

function formatFrequency(value: number | null) {
  return value === null ? "—" : percents.format(value);
}

export function CodonUsageOutput({ data }: { data: CodonUsageResult }) {
  const { codons, valid_codons, distinct_codons, ambiguous_codons } = data;
  const observed = codons.filter(({ count }) => count > 0);
  const metrics = [
    { label: "有效密码子", value: valid_codons },
    { label: "已出现种类", value: distinct_codons },
    { label: "含模糊碱基", value: ambiguous_codons },
  ];
  const tsv = [
    "密码子\t氨基酸\t次数\t频率\t类型",
    ...codons.map(({ codon, count, frequency, amino_acid: amino }) => (
      [codon, amino.abbreviation, count, formatFrequency(frequency), amino.kind === "stop" ? "终止" : ""].join("\t")
    )),
  ].join("\n");

  return (
    <>
      <p className="secondary-text">
        Frame {data.frame} · 跳过前 {data.skipped_bases} 个碱基
        {data.trailing_bases && <> · 末尾不完整 <code>{data.trailing_bases}</code></>}
      </p>
      <dl className="toolkit-metrics">
        {metrics.map(({ label, value }) => (
          <div key={label}>
            <dt className="secondary-text text-sm">{label}</dt><dd>{numbers.format(value)}</dd>
          </div>
        ))}
      </dl>
      <section className="grid gap-2 min-w-0" aria-labelledby="toolkit-usage-chart">
        <h3 id="toolkit-usage-chart" className="font-semibold">密码子使用频率</h3>
        <p className="secondary-text text-sm">频率以有效完整密码子为分母，含终止密码子。图中显示已出现的密码子。</p>
        {observed.length ? (
          <ul className="toolkit-bars" aria-labelledby="toolkit-usage-chart" tabIndex={0}>
            {observed.map(({ codon, frequency, amino_acid: amino }) => (
              <li key={codon}>
                <code>{codon}</code>
                <span className="composition-track" aria-hidden="true">
                  <span className={`composition-bar ${amino.kind === "stop" ? "toolkit-stop-bar" : ""}`}
                    style={{ width: `${(frequency ?? 0) * 100}%` }} />
                </span>
                <span>{formatFrequency(frequency)}{amino.kind === "stop" && <small className="toolkit-codon-stop"> 终止</small>}</span>
              </li>
            ))}
          </ul>
        ) : <p className="secondary-text">当前阅读框没有有效密码子，无法计算频率。</p>}
      </section>
      <section className="grid gap-2 min-w-0" aria-labelledby="toolkit-usage-table">
        <h3 id="toolkit-usage-table" className="font-semibold">完整密码子统计表</h3>
        <div className="toolkit-table-scroll" role="region" aria-labelledby="toolkit-usage-table" tabIndex={0}>
          <table className="toolkit-table" aria-labelledby="toolkit-usage-table">
            <thead><tr><th scope="col">密码子</th><th scope="col">氨基酸</th>
              <th scope="col">次数</th><th scope="col">频率</th></tr></thead>
            <tbody>
              {codons.map(({ codon, count, frequency, amino_acid: amino }) => (
                <tr key={codon}>
                  <th scope="row"><code>{codon}</code></th>
                  <td>{amino.kind === "stop" ? <span className="toolkit-codon-stop">Stop · 终止</span> : (
                    <>{amino.abbreviation} · {amino.name}</>
                  )}</td>
                  <td>{numbers.format(count)}</td>
                  <td>{formatFrequency(frequency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <CopyResult value={tsv} label="复制统计表（TSV）" />
      </section>
    </>
  );
}
