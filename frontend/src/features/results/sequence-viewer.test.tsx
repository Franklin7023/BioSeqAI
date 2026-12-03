// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { SequenceSource } from "./annotations";
import { SequenceViewer } from "./sequence-viewer";

afterEach(cleanup);

it("jumps within a long sequence, opens feature details, and filters marks", () => {
  const source: SequenceSource = {
    id: "long-ref",
    label: "Long reference",
    sequence: "A".repeat(100_000),
    molecule: "DNA",
    type: "reference",
    reference: {
      assembly: "GRCh38",
      chromosome: "chr7",
      start: 0,
      end: 100_000,
      strand: "+",
    },
  };
  render(
    <SequenceViewer
      source={source}
      controls={null}
      orfCount={0}
      annotations={{
        promoterRan: false,
        spliceRan: true,
        features: [
          {
            id: "site",
            kind: "acceptor",
            start: 99_998,
            end: 99_999,
            strand: "+",
            score: 0.8,
          },
        ],
      }}
    />,
  );
  fireEvent.change(screen.getByLabelText("序列位置"), {
    target: { value: 100_000 },
  });
  fireEvent.click(screen.getByRole("button", { name: "跳转" }));
  const marker = screen.getByRole("button", { name: /3′ 剪接受体 · 99,999/ });
  fireEvent.click(marker);
  expect(
    within(screen.getByRole("region", { name: "特征详情" })).getByText("80%"),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("region", { name: "当前区段原始序列" })
      .querySelectorAll("mark"),
  ).toHaveLength(1);
  expect(screen.getByRole("button", { name: "下一段" })).toHaveProperty(
    "disabled",
    true,
  );
  fireEvent.click(screen.getByRole("checkbox", { name: /3′ 剪接受体/ }));
  expect(
    screen.queryByRole("button", { name: /3′ 剪接受体 · 99,999/ }),
  ).toBeNull();
  expect(
    screen
      .getByRole("region", { name: "当前区段原始序列" })
      .querySelectorAll("mark"),
  ).toHaveLength(0);
});
