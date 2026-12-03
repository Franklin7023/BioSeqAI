import type { OrfPage } from "../../api/orf";

type OrfResultsProps = {
  page: OrfPage;
  busy: boolean;
  onPage: (offset: number) => void;
};

export function OrfResults({ page, busy, onPage }: OrfResultsProps) {
  return (
    <section className="panel grid gap-3" aria-labelledby="orf-results-title">
      <h2 id="orf-results-title">ORF 结果</h2>
      {page.total === 0 ? (
        <p role="status">未找到具有明确起始和终止密码子的完整 ORF。</p>
      ) : (
        <>
          <p role="status">
            共 {page.total} 个 · 当前显示 {page.offset + 1}–
            {page.offset + page.orfs.length} 个 · 按长度降序
          </p>
          <p id="orf-coordinate-note" className="secondary-text text-sm">
            坐标使用原序列的 1
            基闭区间。负链沿坐标减小方向读取。核苷酸长度计入终止密码子，翻译省略终止符。
          </p>
          <div
            className="orf-table-wrap"
            role="region"
            aria-label="ORF 结果表格"
            tabIndex={0}
          >
            <table className="orf-table" aria-describedby="orf-coordinate-note">
              <thead>
                <tr>
                  <th scope="col">起始</th>
                  <th scope="col">结束</th>
                  <th scope="col">长度</th>
                  <th scope="col">链向</th>
                  <th scope="col">阅读框</th>
                  <th scope="col">起始 / 终止密码子</th>
                  <th scope="col">氨基酸序列</th>
                </tr>
              </thead>
              <tbody>
                {page.orfs.map((orf) => (
                  <tr key={`${orf.start}-${orf.end}-${orf.frame}`}>
                    <td>{orf.start + 1}</td>
                    <td>{orf.end}</td>
                    <td>{orf.length_nt} nt</td>
                    <td>{orf.strand}</td>
                    <td>{orf.frame > 0 ? `+${orf.frame}` : orf.frame}</td>
                    <td>
                      <code>
                        {orf.start_codon} / {orf.stop_codon}
                      </code>
                    </td>
                    <td>
                      {orf.protein.length <= 30 ? (
                        <code>{orf.protein}</code>
                      ) : (
                        <details>
                          <summary>查看 {orf.protein.length} aa</summary>
                          <code className="orf-protein">{orf.protein}</code>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {page.total > page.limit && (
            <nav className="orf-controls" aria-label="ORF 结果分页">
              <button
                type="button"
                className="button button-secondary"
                disabled={busy || page.offset === 0}
                onClick={() => onPage(page.offset - page.limit)}
              >
                上一页
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={busy || page.offset + page.limit >= page.total}
                onClick={() => onPage(page.offset + page.limit)}
              >
                下一页
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
