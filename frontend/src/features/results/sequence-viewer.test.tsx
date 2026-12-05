// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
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

it("applies window settings, inspects composition with the keyboard, and locates the selected bases", () => {
  const source: SequenceSource = {
    id: "window-ref",
    label: "Window reference",
    sequence: "A".repeat(590) + "GCNNR".repeat(2) + "A".repeat(601),
    type: "reference",
    molecule: "DNA",
    reference: { assembly: "GRCh38", chromosome: "chr7", start: 1000, end: 2201, strand: "-" },
  };
  render(<SequenceViewer source={source} controls={null} orfCount={0}
    annotations={{ features: [], promoterRan: false, spliceRan: false }} />);

  fireEvent.change(screen.getByLabelText("窗口大小（nt）"), { target: { value: "10" } });
  fireEvent.change(screen.getByLabelText("步长（nt）"), { target: { value: "10" } });
  fireEvent.click(screen.getByRole("button", { name: "应用窗口设置" }));
  const curve = screen.getByRole("button", { name: "GC 含量曲线" });
  fireEvent.focus(curve);
  fireEvent.keyDown(curve, { key: "End" });
  expect(screen.getByText("GC 100%")).toBeTruthy();
  expect(screen.getByText("N 40%（4 个）")).toBeTruthy();
  expect(screen.getByText("其他模糊碱基 2 个")).toBeTruthy();
  expect(screen.getByText("chr7:1,602–1,611")).toBeTruthy();
  fireEvent.click(curve);

  expect(screen.getByText(/序列 591–1,190/)).toBeTruthy();
  const bases = screen.getByRole("region", { name: "当前区段原始序列" });
  expect([...bases.querySelectorAll(".base-window")].map((node) => node.textContent).join("")).toBe("GCNNRGCNNR");
});

it("links the helix to a selected track on a negative reference and back to the raw sequence", () => {
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const source: SequenceSource = {
    id: "helix-ref",
    label: "Helix reference",
    sequence: "ACGT".repeat(32) + "AN",
    type: "reference",
    molecule: "DNA",
    reference: { assembly: "GRCh38", chromosome: "chr7", start: 2000, end: 2130, strand: "-" },
  };
  try {
    render(<SequenceViewer source={source} controls={null} orfCount={1}
      annotations={{ promoterRan: false, spliceRan: true, features: [
        { id: "orf", kind: "orf", start: 90, end: 106, strand: "-" },
        { id: "acceptor", kind: "acceptor", start: 103, end: 104, strand: "+", score: 0.8 },
      ] }} />);
    fireEvent.click(screen.getByRole("button", { name: "3D 双螺旋" }));
    const helix = screen.getByRole("region", { name: "3D DNA 双螺旋" });
    fireEvent.click(screen.getByRole("button", { name: /ORF · 91–106/ }));
    expect(within(helix).getByText("序列 80–115")).toBeTruthy();
    expect(within(helix).getByText(/chr7:2,016–2,051/)).toBeTruthy();
    expect(within(helix).getByLabelText("片段内标记")).toHaveProperty("value", "orf");

    fireEvent.change(within(helix).getByLabelText("片段内标记"), { target: { value: "acceptor" } });
    expect(screen.getByRole("button", { name: /3′ 剪接受体 · 104/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByLabelText("3D 定位到序列位置 104")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "特征详情" })).getByText("80%")).toBeTruthy();
    const bases = screen.getByRole("region", { name: "当前区段原始序列" });
    expect(bases.querySelector(".base-helix-cursor")?.textContent).toBe("T");

    fireEvent.change(within(helix).getByLabelText("片段位置"), { target: { value: "130" } });
    expect(within(helix).getByText("序列 95–130")).toBeTruthy();
    expect(bases.querySelector(".base-helix-cursor")?.textContent).toBe("N");
    fireEvent.click(screen.getByRole("checkbox", { name: /3′ 剪接受体/ }));
    expect(within(helix).queryByRole("option", { name: /3′ 剪接受体/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "收起 3D 双螺旋" }));
    expect(screen.queryByRole("region", { name: "3D DNA 双螺旋" })).toBeNull();
    expect(bases.querySelector(".base-helix-cursor")).toBeNull();
  } finally {
    canvas.mockRestore();
  }
});
