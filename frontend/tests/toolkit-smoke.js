// Run with Playwright CLI run-code --filename against the built application.
// prettier-ignore
async (page) => {
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(new URL("/", page.url()).href);
  await page.getByText("BioSeqAI API v1.1.0", { exact: true }).waitFor();
  const canReadClipboard = page.context().browser().browserType().name() === "chromium";
  if (canReadClipboard) {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  }
  await page.getByRole("navigation", { name: "主导航" })
    .getByRole("link", { name: /序列工具箱/ }).click();

  const tabs = page.getByRole("navigation", { name: "序列工具" });
  const input = page.getByRole("textbox", { name: "输入序列" });
  const run = page.getByRole("button", { name: "开始分析" });
  const result = page.getByRole("region", { name: "计算结果", exact: true });
  const selectType = page.getByRole("combobox", { name: "序列类型" });
  const frame = page.getByRole("combobox", { name: "阅读框" });
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const confirmCopy = async (name, expected) => {
    await result.getByRole("button", { name }).click();
    await result.getByText("已复制", { exact: true }).waitFor();
    if (canReadClipboard) {
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      check(copied.includes(expected), `Unexpected clipboard contents for ${name}.`);
    }
  };

  await run.click();
  await page.getByRole("alert").filter({ hasText: "序列为空" }).waitFor();
  await input.fill("AT?G");
  await run.click();
  await page.getByRole("alert").waitFor();
  await input.fill("ACGN");
  await run.click();
  await page.getByRole("alert").filter({ hasText: "请手动选择 DNA 或 RNA" }).waitFor();
  await selectType.selectOption("RNA");
  await run.click();
  await result.getByText("NCGU", { exact: true }).waitFor();
  await selectType.selectOption("DNA");
  await input.fill("ATGC");
  await run.click();
  await result.getByText("TACG", { exact: true }).waitFor();
  await result.getByText("GCAT", { exact: true }).waitFor();
  await confirmCopy("复制反向互补序列", "GCAT");
  await page.getByRole("button", { name: "清空输入" }).click();
  check(await input.inputValue() === "", "Clear input did not empty the form.");
  await result.getByText("输入序列后点击「开始分析」。").waitFor();

  await tabs.getByRole("link", { name: "转录与翻译" }).click();
  await page.getByRole("region", { name: "转录与翻译", exact: true }).waitFor();
  await input.fill("TTAAAAAGCCAT");
  await page.getByRole("combobox", { name: "DNA 链类型" }).selectOption("template");
  await run.click();
  await result.getByText("AUGGCUUUUUAA", { exact: true }).waitFor();
  await result.getByText("MAF*", { exact: true }).waitFor();
  await result.getByRole("row", { name: /UAA.*Stop.*终止/ }).waitFor();
  await confirmCopy("复制氨基酸序列", "MAF*");
  await selectType.selectOption("RNA");
  check(await page.getByRole("combobox", { name: "DNA 链类型" }).count() === 0, "RNA still shows DNA strand settings.");
  await input.fill("C" + "AUG".repeat(101) + "UAA");
  await frame.selectOption("2");
  await run.click();
  await result.getByText("1–100 / 102", { exact: true }).waitFor();
  await result.getByRole("button", { name: "下一页" }).click();
  await result.getByText("101–102 / 102", { exact: true }).waitFor();
  await result.getByRole("row", { name: /305.*UAA.*Stop/ }).waitFor();
  await input.fill("AU");
  await frame.selectOption("3");
  await run.click();
  await result.getByText("当前阅读框没有完整密码子。", { exact: true }).waitFor();

  await tabs.getByRole("link", { name: "密码子统计" }).click();
  await page.getByRole("region", { name: "密码子统计", exact: true }).waitFor();
  await input.fill("AUGGCNAUGUAANN");
  await run.click();
  const usage = result.getByRole("table", { name: "完整密码子统计表" });
  await usage.getByRole("row", { name: /AUG.*Met.*2.*66.67%/ }).waitFor();
  await usage.getByRole("row", { name: /UAA.*Stop.*1.*33.33%/ }).waitFor();
  check(await usage.getByRole("row").count() === 65, "The table must list 64 codons and a header.");
  check(await result.getByRole("list", { name: "密码子使用频率" }).getByRole("listitem").count() === 2,
    "The frequency chart must show exactly two observed codons.");
  await confirmCopy("复制统计表（TSV）", "AUG\tMet\t2\t66.67%");
  await input.fill("NNNAA");
  await selectType.selectOption("RNA");
  await run.click();
  await result.getByText("当前阅读框没有有效密码子，无法计算频率。", { exact: true }).waitFor();
  await usage.getByRole("row", { name: /AUG.*Met.*0.*—/ }).waitFor();

  await page.reload();
  await page.getByRole("region", { name: "密码子统计", exact: true }).waitFor();
  check(await tabs.getByRole("link", { name: "密码子统计" }).getAttribute("aria-current") === "page",
    "The selected tool should remain active after reload.");
  await input.fill("AUGGCNAUGUAANN");
  await run.click();
  await result.getByRole("row", { name: /AUG.*Met.*66.67%/ }).waitFor();
  for (const width of [1440, 1024, 760]) {
    await page.setViewportSize({ width, height: 1000 });
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `Toolkit overflows at ${width}px.`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  check(!pageErrors.length, pageErrors.join("\n"));
  return `Toolkit browser smoke passed on ${page.context().browser().version()}.`;
}
