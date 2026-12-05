import { Link, useSearchParams } from "react-router";
import type { OrfPage } from "../api/orf";
import type { ValidSequence } from "../api/sequences";
import { PageHeading } from "../components/page-heading";
import { OrfAnalysis } from "../features/orf/orf-analysis";
import { PromoterAnalysis } from "../features/promoter/promoter-analysis";
import type { ReferenceResult } from "../features/results/annotations";
import type { SequenceSession } from "../features/sequence-analysis/session";
import { SpliceAnalysis } from "../features/splicing/splice-analysis";
import { features } from "../navigation";
import "../features/orf/orf.css";

type FeaturesProps = {
  session: SequenceSession | null;
  onSelect: (index: number) => void;
  onOrfs: (record: ValidSequence, page: OrfPage) => void;
  onDirectOrfs: (record: ValidSequence, page: OrfPage) => ValidSequence;
  onReference: (result: ReferenceResult) => void;
};

export function Features({
  session,
  onSelect,
  onOrfs,
  onDirectOrfs,
  onReference,
}: FeaturesProps) {
  const [searchParams] = useSearchParams();
  const method = searchParams.get("method");
  const promoterSelected = method === "promoter";
  const spliceSelected = method === "splice";
  const orfSelected = !promoterSelected && !spliceSelected;
  const records =
    session?.batch.records.filter((record) => record.status === "valid") ?? [];
  const active =
    records.find((record) => record.index === session?.selectedIndex) ??
    records[0];

  return (
    <div className="grid gap-6">
      <PageHeading title={features.label} description={features.summary} />
      <nav aria-label="分析方法" className="flex flex-wrap gap-2">
        <Link
          to={features.path}
          aria-current={orfSelected ? "page" : undefined}
          className={`button ${orfSelected ? "button-primary" : "button-secondary"}`}
        >
          ORF 识别
        </Link>
        <Link
          to={`${features.path}?method=promoter`}
          aria-current={promoterSelected ? "page" : undefined}
          className={`button ${promoterSelected ? "button-primary" : "button-secondary"}`}
        >
          DNA 启动子识别
        </Link>
        <Link
          to={`${features.path}?method=splice`}
          aria-current={spliceSelected ? "page" : undefined}
          className={`button ${spliceSelected ? "button-primary" : "button-secondary"}`}
        >
          剪接位点预测
        </Link>
      </nav>
      {active && (orfSelected || records.length > 1) && (
        <div className="panel grid gap-2">
          {records.length > 1 ? (
            <>
              <label htmlFor="feature-record" className="font-semibold">
                当前序列
              </label>
              <select
                id="feature-record"
                className="orf-select"
                value={active.index}
                onChange={(event) => onSelect(Number(event.target.value))}
              >
                {records.map((record) => (
                  <option value={record.index} key={record.index}>
                    第 {record.index} 条 · {record.name}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <p className="orf-record-name">{active.name}</p>
          )}
          <p className="secondary-text">
            {active.molecule ?? "类型待确认"} · {active.statistics.length} nt
          </p>
        </div>
      )}
      {promoterSelected ? (
        <PromoterAnalysis record={active} onResult={onReference} />
      ) : spliceSelected ? (
        <SpliceAnalysis record={active} onResult={onReference} />
      ) : (
        <OrfAnalysis
          record={active}
          onResult={onOrfs}
          onDirectResult={onDirectOrfs}
        />
      )}
    </div>
  );
}
