import { Dna } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  featureKinds,
  featureLabels,
  referenceSpan,
  spanLabel,
  type FeatureKind,
  type SequenceFeature,
  type SequenceSource,
} from "./annotations";
import { SequenceHelix } from "./sequence-helix";
import { SequenceBases, SequenceTracks } from "./sequence-tracks";
import type { CompositionWindow } from "./window-composition";
import { WindowCompositionTracks } from "./window-composition-tracks";

const zoomLevels = [60, 120, 300, 600, 1200];
const percent = new Intl.NumberFormat("zh-CN", {
  style: "percent",
  maximumFractionDigits: 2,
});

export function SequenceViewer({
  source,
  annotations,
  controls,
  orfCount,
}: {
  source: SequenceSource;
  annotations: {
    features: SequenceFeature[];
    promoterRan: boolean;
    spliceRan: boolean;
  };
  controls: ReactNode;
  orfCount: number;
}) {
  const [position, setPosition] = useState(0);
  const [zoom, setZoom] = useState(source.type === "reference" ? 600 : 120);
  const [jump, setJump] = useState("");
  const [disabled, setDisabled] = useState<FeatureKind[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [compositionWindow, setCompositionWindow] = useState<CompositionWindow | null>(null);
  const [helixOpen, setHelixOpen] = useState(false);
  const [helixPosition, setHelixPosition] = useState<number | null>(null);
  const [helixBase, setHelixBase] = useState<number | null>(null);
  const length = source.sequence.length;
  const width = Math.min(length, zoom);
  const lastStart = length - width;
  const start = Math.min(lastStart, position);
  const end = start + width;
  const { features, promoterRan, spliceRan } = annotations;
  const enabled = featureKinds.filter((kind) => !disabled.includes(kind));
  const visible = useMemo(
    () =>
      features.filter(
        (item) =>
          item.start < end && item.end > start && !disabled.includes(item.kind),
      ),
    [features, start, end, disabled],
  );
  const focus = features.find(
    (item) => item.id === (hovered ?? selected) && enabled.includes(item.kind),
  );
  const activeFeature = visible.find((item) => item.id === selected);
  const helixCenter = helixPosition ??
    (activeFeature ? Math.floor((Math.max(start, activeFeature.start) + Math.min(end, activeFeature.end) - 1) / 2) : start);
  const showHelix = source.molecule !== "RNA" && helixOpen && length > 0;
  const counts = features.reduce(
    (values, feature) => {
      values[feature.kind] += 1;
      return values;
    },
    { promoter: 0, donor: 0, acceptor: 0, orf: 0 },
  );

  function moveTo(offset: number) {
    setPosition(Math.min(lastStart, Math.max(0, offset)));
    setHovered(null);
    setHelixPosition(null);
    setHelixBase(null);
  }

  function changeZoom(value: number) {
    const nextWidth = Math.min(value, length);
    const midpoint = start + (width - 1) / 2;
    setPosition(
      Math.min(
        length - nextWidth,
        Math.max(0, Math.round(midpoint - (nextWidth - 1) / 2)),
      ),
    );
    setHovered(null);
    setHelixPosition(null);
    setHelixBase(null);
    setZoom(value);
  }

  function jumpToPosition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const offset = Number(jump) - 1;
    if (Number.isInteger(offset) && offset >= 0 && offset < length) {
      moveTo(offset);
      setJump("");
    }
  }

  function select(feature: SequenceFeature) {
    setSelected(feature.id);
    setHovered(null);
    setHelixPosition(null);
    setHelixBase(null);
  }

  function pickHelixBase(position: number, feature?: SequenceFeature, center = helixCenter) {
    setHelixPosition(center);
    setHelixBase(position);
    setSelected(feature?.id ?? null);
    setHovered(null);
  }

  return (
    <div className="results-layout">
      <section
        className="panel results-viewer grid gap-4"
        aria-labelledby="viewer-heading"
      >
        <div className="results-heading">
          <div className="grid gap-1">
            <h2 id="viewer-heading">序列浏览器</h2>
            <p
              className="secondary-text results-coordinates"
              aria-live="polite"
            >
              序列 {spanLabel(start, end)} / {length.toLocaleString("zh-CN")} nt
              {source.type === "reference" &&
                ` · ${referenceSpan(source, start, end)} (${source.reference.strand})`}
            </p>
          </div>
          <div className="results-view-size">
            <label className="results-view-size">
              每屏长度
              <select
                value={zoom}
                onChange={(event) => changeZoom(Number(event.target.value))}
              >
                {zoomLevels.map((level) => (
                  <option key={level} value={level}>
                    {level} nt
                  </option>
                ))}
              </select>
            </label>
            {source.molecule !== "RNA" && length > 0 && (
              <button type="button" className="button button-secondary result-helix-toggle"
                aria-expanded={showHelix} aria-controls={showHelix ? "results-helix" : undefined}
                onClick={() => {
                  setHelixOpen((current) => !current);
                  setHelixBase(null);
                  setHelixPosition(null);
                }}>
                <Dna size={16} aria-hidden="true" />
                {showHelix ? "收起 3D 双螺旋" : "3D 双螺旋"}
              </button>
            )}
          </div>
        </div>
        <div className="results-view-nav">
          <div className="results-pager" aria-label="分段导航">
            <button
              type="button"
              className="button button-secondary"
              disabled={start === 0}
              onClick={() => moveTo(start - width)}
            >
              上一段
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={start === lastStart}
              onClick={() => moveTo(start + width)}
            >
              下一段
            </button>
          </div>
          <form className="results-jump" onSubmit={jumpToPosition}>
            <label htmlFor="results-jump">序列位置</label>
            <input
              id="results-jump"
              type="number"
              min={1}
              max={length}
              step={1}
              required
              value={jump}
              placeholder={String(start + 1)}
              onChange={(event) => setJump(event.target.value)}
            />
            <button type="submit" className="button button-secondary">
              跳转
            </button>
          </form>
        </div>
        {lastStart > 0 && (
          <input
            type="range"
            className="results-slider"
            aria-label="移动序列视野"
            aria-valuetext={`序列位置 ${start + 1}`}
            min={0}
            max={lastStart}
            value={start}
            onChange={(event) => moveTo(Number(event.target.value))}
          />
        )}
        <fieldset className="results-legend">
          <legend>图例与筛选</legend>
          <div>
            {featureKinds.map((kind) => (
              <label key={kind} className={`feature-text-${kind}`}>
                <input
                  type="checkbox"
                  checked={enabled.includes(kind)}
                  onChange={() => {
                    setDisabled((current) =>
                      current.includes(kind)
                        ? current.filter((item) => item !== kind)
                        : [...current, kind],
                    );
                    setHovered(null);
                  }}
                />
                {featureLabels[kind]} ·{" "}
                {kind === "orf" ? orfCount : counts[kind]}
              </label>
            ))}
          </div>
        </fieldset>
        {showHelix && (
          <SequenceHelix source={source} start={start} end={end} center={helixCenter}
            features={visible} selected={activeFeature} picked={helixBase}
            onCenter={(offset) => pickHelixBase(offset, undefined, offset)}
            onPick={pickHelixBase} />
        )}
        <SequenceTracks
          start={start}
          end={end}
          length={length}
          features={visible}
          enabled={enabled}
          activeId={selected}
          cursor={showHelix ? helixBase : null}
          onHover={(item) => setHovered(item?.id ?? null)}
          onSelect={select}
        >
          <WindowCompositionTracks
            source={source}
            start={start}
            end={end}
            selected={compositionWindow}
            onSelect={(window) => {
              setCompositionWindow(window);
              if (window) moveTo(window.start);
            }}
          />
        </SequenceTracks>
        <SequenceBases
          sequence={source.sequence}
          start={start}
          end={end}
          features={visible}
          focus={focus}
          windowRange={compositionWindow}
          cursor={showHelix ? helixBase : null}
        />
        <p className="secondary-text text-sm">
          {source.type === "reference"
            ? `序列沿 ${source.reference.strand} 链的 5′ → 3′ 方向展示。启动子${promoterRan ? "有重叠预测结果" : "暂无结果"}，剪接${spliceRan ? "有重叠预测结果" : "暂无结果"}。`
            : "原序列按输入方向展示。人类参考预测可从对应的 GRCh38 序列查看。"}
        </p>
        {controls}
      </section>
      <section
        className="panel results-detail grid gap-3"
        aria-labelledby="result-details"
      >
        <h2 id="result-details">特征详情</h2>
        <FeatureDetails
          feature={focus}
          length={length}
          onLocate={(feature) => moveTo(feature.start)}
        />
      </section>
      <FeatureList
        key={`${start}:${end}:${disabled.join(":")}`}
        features={visible}
        length={length}
        activeId={selected ?? undefined}
        onSelect={select}
      />
    </div>
  );
}

function FeatureDetails({
  feature,
  length,
  onLocate,
}: {
  feature?: SequenceFeature;
  length: number;
  onLocate: (feature: SequenceFeature) => void;
}) {
  if (!feature)
    return (
      <p className="secondary-text">
        悬停或选择轨道上的标记可查看坐标和分析详情。
      </p>
    );
  const left = Math.max(0, feature.start);
  const right = Math.min(length, feature.end);
  return (
    <>
      <p className={`results-kind feature-text-${feature.kind}`}>
        {featureLabels[feature.kind]}
      </p>
      <dl className="results-detail-values">
        <dt>序列位置</dt>
        <dd>
          {spanLabel(left, right)}
          {(left !== feature.start || right !== feature.end) &&
            "（区间内部分）"}
        </dd>
        {feature.genomic && (
          <>
            <dt>参考坐标</dt>
            <dd>
              {feature.genomic.chromosome}:
              {spanLabel(feature.genomic.start, feature.genomic.end)}
            </dd>
          </>
        )}
        <dt>链向</dt>
        <dd>{feature.strand} 链</dd>
        <dt>长度</dt>
        <dd>{feature.end - feature.start} nt</dd>
        {feature.frame !== undefined && (
          <>
            <dt>阅读框</dt>
            <dd>
              {feature.frame > 0 ? "+" : ""}
              {feature.frame}（相对所选序列）
            </dd>
          </>
        )}
        {feature.score !== undefined && (
          <>
            <dt>模型分数</dt>
            <dd>{percent.format(feature.score)}</dd>
          </>
        )}
        {feature.model && (
          <>
            <dt>模型</dt>
            <dd>
              {feature.model} · {feature.revision?.slice(0, 7)}
            </dd>
          </>
        )}
      </dl>
      {feature.kind === "promoter" && (
        <p className="secondary-text text-sm">分数适用于整个候选窗口。</p>
      )}
      {feature.kind === "donor" && (
        <p className="secondary-text text-sm">上游外显子的最后一个碱基。</p>
      )}
      {feature.kind === "acceptor" && (
        <p className="secondary-text text-sm">下游外显子的第一个碱基。</p>
      )}
      {feature.protein && (
        <details>
          <summary>氨基酸序列</summary>
          <code className="results-protein">{feature.protein}</code>
        </details>
      )}
      <button
        type="button"
        className="button button-secondary"
        onClick={() => onLocate(feature)}
      >
        定位到特征
      </button>
    </>
  );
}

function FeatureList({
  features,
  length,
  activeId,
  onSelect,
}: {
  features: SequenceFeature[];
  length: number;
  activeId?: string;
  onSelect: (feature: SequenceFeature) => void;
}) {
  const [page, setPage] = useState(0);
  const perPage = 20;
  const maxPage = Math.max(0, Math.ceil(features.length / perPage) - 1);
  const current = Math.min(page, maxPage);
  const first = current * perPage;
  return (
    <section
      className="panel results-feature-list grid gap-3"
      aria-labelledby="feature-list-heading"
    >
      <h2 id="feature-list-heading">当前区段特征</h2>
      {features.length === 0 ? (
        <p className="secondary-text">当前区段没有可见标记。</p>
      ) : (
        <>
          <div className="results-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">类型</th>
                  <th scope="col">序列位置</th>
                  <th scope="col">链向</th>
                  <th scope="col">分数／阅读框</th>
                </tr>
              </thead>
              <tbody>
                {features.slice(first, first + perPage).map((feature) => (
                  <tr
                    key={feature.id}
                    className={
                      activeId === feature.id ? "is-current" : undefined
                    }
                  >
                    <td>
                      <button
                        className={`results-pick feature-text-${feature.kind}`}
                        type="button"
                        aria-pressed={activeId === feature.id}
                        onClick={() => onSelect(feature)}
                      >
                        {featureLabels[feature.kind]}
                      </button>
                    </td>
                    <td>
                      {spanLabel(
                        Math.max(0, feature.start),
                        Math.min(length, feature.end),
                      )}
                    </td>
                    <td>{feature.strand}</td>
                    <td>
                      {feature.score !== undefined
                        ? percent.format(feature.score)
                        : (feature.frame ?? "—")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {maxPage > 0 && (
            <div className="results-pager">
              <button
                type="button"
                className="button button-secondary"
                disabled={current === 0}
                onClick={() => setPage(current - 1)}
              >
                上一页特征
              </button>
              <span className="secondary-text">
                {first + 1}–{Math.min(first + perPage, features.length)} /{" "}
                {features.length}
              </span>
              <button
                type="button"
                className="button button-secondary"
                disabled={current === maxPage}
                onClick={() => setPage(current + 1)}
              >
                下一页特征
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
