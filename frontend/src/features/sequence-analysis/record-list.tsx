import type { SequenceSession } from "./session";

type RecordListProps = {
  session: SequenceSession | null;
  busy: boolean;
  onSelect: (index: number) => void;
};

export function RecordList({ session, busy, onSelect }: RecordListProps) {
  const records = session?.batch.records ?? [];
  const validCount = records.filter(
    (record) => record.status === "valid",
  ).length;
  const failedCount = records.length - validCount;

  return (
    <section
      className="panel grid gap-3 min-w-0"
      aria-labelledby="validation-heading"
    >
      <h2 id="validation-heading">校验结果</h2>
      {session === null ? (
        <p className="secondary-text">提交序列后，可逐条查看校验结果和统计。</p>
      ) : (
        <>
          <div role="status">
            <p className="sequence-wrap">
              {session.source} ·{" "}
              {session.batch.input_format === "fasta" ? "FASTA" : "纯序列"}
            </p>
            <p className="secondary-text">
              {records.length} 条记录 · {validCount} 条有效 · {failedCount}{" "}
              条需修正
            </p>
          </div>
          <ul className="sequence-records">
            {records.map((record) => {
              const selected = session.selectedIndex === record.index;
              return (
                <li className="sequence-record" key={record.index}>
                  <div className="min-w-0">
                    <p className="sequence-wrap font-semibold">
                      第 {record.index} 条 · {record.name}
                    </p>
                    {record.status === "valid" ? (
                      <p className="secondary-text">
                        {record.molecule ?? "类型待确认"} ·{" "}
                        {record.statistics.length.toLocaleString("zh-CN")} nt
                        {record.statistics.unknown_count > 0 &&
                          ` · ${record.statistics.unknown_count} 个 N`}
                        {record.statistics.other_ambiguity_count > 0 &&
                          ` · ${record.statistics.other_ambiguity_count} 个其他歧义碱基`}
                      </p>
                    ) : (
                      <ul className="record-errors">
                        {record.issues.map((issue) => (
                          <li key={issue.code}>{issue.message}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {record.status === "valid" ? (
                    <button
                      className="button button-secondary record-button"
                      type="button"
                      aria-label={`查看第 ${record.index} 条序列的统计`}
                      aria-pressed={selected}
                      disabled={busy}
                      onClick={() => onSelect(record.index)}
                    >
                      {selected ? "当前记录" : "查看统计"}
                    </button>
                  ) : (
                    <span className="record-invalid">需修正</span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
