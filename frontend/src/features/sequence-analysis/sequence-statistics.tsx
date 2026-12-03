import { Link } from "react-router";
import type { Molecule, ValidSequence } from "../../api/sequences";
import { features } from "../../navigation";

const integers = new Intl.NumberFormat("zh-CN");
const fractions = new Intl.NumberFormat("zh-CN", {
  style: "percent",
  maximumFractionDigits: 2,
});

function displayFraction(value: number | null) {
  return value === null ? "不可计算" : fractions.format(value);
}

type StatisticsProps = {
  record: ValidSequence;
  busy: boolean;
  onMoleculeSelected: (molecule: Molecule) => void;
};

export function SequenceStatistics({
  record,
  busy,
  onMoleculeSelected,
}: StatisticsProps) {
  const stats = record.statistics;
  const otherLabel = record.molecule === "RNA" ? "AU 含量" : "AT / AU 含量";
  const metrics = [
    { label: "序列长度", value: `${integers.format(stats.length)} nt` },
    { label: "GC 含量", value: displayFraction(stats.gc_fraction) },
    {
      label: record.molecule === "DNA" ? "AT 含量" : otherLabel,
      value:
        record.molecule === null && stats.canonical_count > 0
          ? "待确认类型"
          : displayFraction(stats.at_or_au_fraction),
    },
    {
      label: "未知碱基 N",
      value: integers.format(stats.unknown_count),
      detail: `其他歧义碱基 ${integers.format(stats.other_ambiguity_count)}`,
    },
  ];

  return (
    <section className="grid gap-4" aria-labelledby="analysis-statistics">
      <div className="grid gap-1">
        <h2 id="analysis-statistics" className="sequence-section-title">
          基础统计
        </h2>
        <p className="sequence-wrap secondary-text">
          第 {record.index} 条 · {record.name} ·{" "}
          {record.molecule ?? "类型待确认"}
        </p>
        {record.molecule && (
          <Link to={features.path} className="button button-secondary">
            前往 ORF 识别
          </Link>
        )}
      </div>
      {record.molecule === null && (
        <div className="panel molecule-picker">
          <p>
            序列中没有 T 或 U。
            {stats.canonical_count > 0
              ? "确认类型后可查看 AT 或 AU 含量。"
              : "可以为这条记录指定 DNA 或 RNA 类型。"}
          </p>
          <div className="sequence-actions">
            <button
              className="button button-secondary"
              type="button"
              disabled={busy}
              onClick={() => onMoleculeSelected("DNA")}
            >
              指定为 DNA
            </button>
            <button
              className="button button-secondary"
              type="button"
              disabled={busy}
              onClick={() => onMoleculeSelected("RNA")}
            >
              指定为 RNA
            </button>
          </div>
        </div>
      )}
      <dl className="sequence-metrics">
        {metrics.map(({ label, value, detail }) => (
          <div className="panel sequence-metric" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            {detail && <dd className="metric-note">{detail}</dd>}
          </div>
        ))}
      </dl>
      <section
        className="panel grid gap-3"
        aria-labelledby="composition-heading"
      >
        <h2 id="composition-heading">碱基组成</h2>
        <table
          className="composition-table"
          aria-describedby="composition-basis"
        >
          <thead>
            <tr>
              <th scope="col">碱基</th>
              <th scope="col">数量</th>
              <th scope="col">占序列全长</th>
            </tr>
          </thead>
          <tbody>
            {stats.composition.map(({ symbol, count, fraction }) => (
              <tr key={symbol}>
                <th scope="row">{symbol}</th>
                <td>{integers.format(count)}</td>
                <td>
                  <div className="composition-value">
                    <div className="composition-track" aria-hidden="true">
                      <div
                        className="composition-bar"
                        style={{ width: `${fraction * 100}%` }}
                      />
                    </div>
                    <span>{fractions.format(fraction)}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p id="composition-basis" className="composition-basis">
          {stats.canonical_count > 0
            ? `GC 和 AT/AU 含量以 ${integers.format(stats.canonical_count)} 个明确碱基为分母。`
            : "序列没有明确碱基，无法计算 GC 和 AT/AU 含量。"}
          组成比例以序列全长为分母。
        </p>
      </section>
    </section>
  );
}
