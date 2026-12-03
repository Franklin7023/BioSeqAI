import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { HealthStatus } from "./health-status";

function healthyResponse() {
  return Response.json({ data: { status: "ok", service: "BioSeqAI", version: "0.1.0" } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("checks the health endpoint and displays the backend version", async () => {
  const fetchStub = vi.fn().mockResolvedValue(healthyResponse());
  vi.stubGlobal("fetch", fetchStub);

  render(<HealthStatus />);

  expect(screen.getByText("正在检查后端服务…")).toBeDefined();
  expect(await screen.findByText("BioSeqAI API v0.1.0")).toBeDefined();
  expect(fetchStub).toHaveBeenCalledWith("/api/v1/health", expect.objectContaining({
    cache: "no-store",
    signal: expect.any(AbortSignal),
  }));
});

test("can recover from an unavailable backend", async () => {
  const fetchStub = vi.fn()
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce(healthyResponse());
  vi.stubGlobal("fetch", fetchStub);

  render(<HealthStatus />);

  expect(await screen.findByText("无法连接后端")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "重新检查" }));

  expect(await screen.findByText("后端已连接")).toBeDefined();
  expect(fetchStub).toHaveBeenCalledTimes(2);
});

test("does not report a connection from a malformed success response", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: { status: "ok" } })));

  render(<HealthStatus />);

  expect(await screen.findByText("无法连接后端")).toBeDefined();
  expect(screen.queryByText("后端已连接")).toBeNull();
});
