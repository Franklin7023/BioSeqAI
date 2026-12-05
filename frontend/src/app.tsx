import { useState } from "react";
import { Link, Route, Routes } from "react-router";
import type { OrfPage } from "./api/orf";
import type { ValidSequence } from "./api/sequences";
import { AppShell } from "./components/app-shell";
import { PageHeading } from "./components/page-heading";
import {
  storeReference,
  type OrfPages,
  type ReferenceResult,
} from "./features/results/annotations";
import type { SequenceSession } from "./features/sequence-analysis/session";
import { about, features, results, sequence, toolkit } from "./navigation";
import { About } from "./pages/about";
import { Dashboard } from "./pages/dashboard";
import { Features } from "./pages/features";
import { Results } from "./pages/results";
import { SequenceAnalysis } from "./pages/sequence-analysis";
import { Toolkit } from "./pages/toolkit";

export function App() {
  const [session, setSession] = useState<SequenceSession | null>(null);
  const [referenceResults, setReferenceResults] = useState<ReferenceResult[]>(
    [],
  );
  const [referenceOrfs, setReferenceOrfs] = useState<Record<string, OrfPages>>(
    {},
  );

  function saveImportedOrfs(record: ValidSequence, page: OrfPage) {
    setSession((current) => {
      if (!current?.batch.records.includes(record)) return current;
      const run = current.orfRuns?.[record.index];
      const pages = run?.record === record ? run.pages : {};
      return {
        ...current,
        orfRuns: {
          ...current.orfRuns,
          [record.index]: { record, pages: { ...pages, [page.offset]: page } },
        },
      };
    });
  }

  function saveDirectOrfs(record: ValidSequence, page: OrfPage) {
    const index = (session?.batch.records.at(-1)?.index ?? 0) + 1;
    const saved = { ...record, index };
    setSession((current) => ({
      batch: {
        input_format: current?.batch.input_format ?? "plain",
        records: [...(current?.batch.records ?? []), saved],
      },
      source: current ? "会话序列" : "ORF 直接输入",
      selectedIndex: index,
      orfRuns: {
        ...current?.orfRuns,
        [index]: { record: saved, pages: { [page.offset]: page } },
      },
    }));
    return saved;
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route
          path={sequence.path}
          element={
            <SequenceAnalysis session={session} onSessionChange={setSession} />
          }
        />
        <Route
          path={features.path}
          element={
            <Features
              session={session}
              onOrfs={saveImportedOrfs}
              onDirectOrfs={saveDirectOrfs}
              onReference={(value) =>
                setReferenceResults((current) => storeReference(current, value))
              }
              onSelect={(selectedIndex) =>
                setSession(
                  (current) => current && { ...current, selectedIndex },
                )
              }
            />
          }
        />
        <Route
          path={results.path}
          element={
            <Results
              session={session}
              referenceResults={referenceResults}
              referenceOrfs={referenceOrfs}
              onImportedOrfs={saveImportedOrfs}
              onReferenceOrfs={(id, page) => {
                setReferenceOrfs((current) => ({
                  ...current,
                  [id]: { ...current[id], [page.offset]: page },
                }));
              }}
            />
          }
        />
        <Route path={toolkit.path} element={<Toolkit />} />
        <Route path={about.path} element={<About />} />
        <Route
          path="*"
          element={
            <div className="grid gap-4">
              <PageHeading
                title="页面不存在"
                description="请从导航选择一个分析页面。"
              />
              <Link to="/" className="button button-secondary">
                返回首页
              </Link>
            </div>
          }
        />
      </Route>
    </Routes>
  );
}
