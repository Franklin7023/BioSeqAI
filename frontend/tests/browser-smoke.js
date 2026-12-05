// Run with Playwright CLI run-code --filename against the built application.
// prettier-ignore
async (page) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(new URL("/", page.url()).href);

  const nav = page.getByRole("navigation", { name: "主导航" });
  const clickNav = (name) =>
    nav.getByRole("link", { name, exact: true }).click();
  const check = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const confirmNoOverflow = async (width) => {
    await page.setViewportSize({ width, height: 950 });
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    check(fits, `Page overflows horizontally at ${width}px.`);
  };

  await page.getByText("后端已连接", { exact: true }).waitFor();
  await clickNav("结果可视化");
  await page.getByRole("heading", { name: "尚无可浏览的序列" }).waitFor();
  await clickNav("功能识别");
  const directOrf = page.getByRole("textbox", { name: "DNA / RNA 序列" });
  await directOrf.fill("AUG GCU\nUAA");
  await page.getByRole("button", { name: "开始识别 ORF" }).click();
  await page.getByRole("region", { name: "ORF 结果表格" })
    .getByRole("cell", { name: "MA", exact: true }).waitFor();
  await page.getByRole("link", { name: "在序列视图查看" }).click();
  await page.getByRole("button", { name: "ORF · 1–9 · + 链", exact: true }).waitFor();
  await clickNav("序列分析");
  await page.getByRole("button", { name: "开始分析" }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: /请粘贴序列/ })
    .waitFor();
  await page.getByRole("button", { name: "上传 FASTA" }).click();
  await page.locator("#fasta-file").setInputFiles({
    name: "smoke.fasta",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "\ufeff>reverse DNA\r\nTTATGCCAT\r\n>RNA\r\nAUGGCUUAAN\r\n>empty\r\n",
    ),
  });
  await page.getByRole("button", { name: "开始分析" }).click();
  const validation = page.getByRole("region", { name: "校验结果" });
  await validation.getByText(/3 条记录 · 2 条有效 · 1/).waitFor();
  await validation.getByText("序列为空，请补充碱基。").waitFor();
  await validation
    .getByRole("button", { name: "查看第 2 条序列的统计" })
    .click();
  await page
    .getByRole("region", { name: "基础统计" })
    .getByText("33.33%", { exact: true })
    .waitFor();

  await clickNav("功能识别");
  const current = page.getByRole("combobox", { name: "当前序列", exact: true });
  check(
    (await current.inputValue()) === "2",
    "The selected FASTA record was lost.",
  );
  await page.getByRole("button", { name: "开始识别 ORF" }).click();
  await page.getByText("AUG / UAA", { exact: true }).waitFor();
  await current.selectOption("1");
  await page.getByRole("button", { name: "开始识别 ORF" }).click();
  const orfTable = page.getByRole("region", { name: "ORF 结果表格" });
  await orfTable.getByRole("cell", { name: "-1", exact: true }).waitFor();
  await orfTable.getByRole("cell", { name: "MA", exact: true }).waitFor();
  await page.getByRole("link", { name: "在序列视图查看" }).click();
  await page
    .getByRole("button", { name: "ORF · 1–9 · - 链", exact: true })
    .waitFor();

  await clickNav("功能识别");
  const methods = page.getByRole("navigation", { name: "分析方法" });
  await methods.getByRole("link", { name: "DNA 启动子识别" }).click();
  await page.getByRole("combobox", { name: "染色体" }).selectOption("chr7");
  await page
    .getByRole("spinbutton", { name: "起始位置（1 基）" })
    .fill("290001");
  const promoterInput = page.getByRole("textbox", { name: "直接输入 DNA 序列" });
  await promoterInput.fill("ACGT");
  await page.getByRole("button", { name: "预测启动子" }).click();
  await page.getByRole("alert").filter({ hasText: /当前为 4 bp/ }).waitFor();
  await promoterInput.fill("");
  const promoterResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/promoters/predict") && response.ok());
  await page.getByRole("button", { name: "预测启动子" }).click();
  const { data: reference } = await (await promoterResponse).json();
  await page
    .getByRole("region", { name: "窗口分类结果" })
    .getByText(/启动子候选窗口 ·/)
    .waitFor();
  await promoterInput.fill(reference.sequence.toLowerCase().match(/.{1,60}/g).join("\n"));
  await page.getByRole("button", { name: "预测启动子" }).click();
  await page.getByRole("region", { name: "窗口分类结果" })
    .getByText(/启动子候选窗口 ·/).waitFor();

  await methods.getByRole("link", { name: "剪接位点预测" }).click();
  await current.selectOption("2");
  await page.getByRole("button", { name: "使用已导入序列" }).click();
  const input = page.getByRole("textbox", { name: "参考序列（可选）" });
  check(
    (await input.inputValue()) === "AUGGCUUAAN",
    "The wrong FASTA record reached splice input.",
  );
  await page.getByRole("combobox", { name: "染色体" }).selectOption("chr7");
  await page
    .getByRole("spinbutton", { name: "起始位置（1 基）" })
    .fill("289900");
  await page
    .getByRole("spinbutton", { name: "终止位置（包含）" })
    .fill("291488");
  await page.getByRole("button", { name: "预测剪接位点" }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: /输入序列与指定 GRCh38/ })
    .waitFor();
  await input.fill("");
  await page.getByRole("button", { name: "预测剪接位点" }).click();
  const splice = page.getByRole("region", { name: "剪接位点结果" });
  await splice.getByText("5′ 供体 · 2", { exact: true }).waitFor();
  await splice.getByText("3′ 受体 · 2", { exact: true }).waitFor();
  await splice.getByRole("link", { name: "在序列视图查看" }).click();
  await page.getByRole("button", { name: "识别当前序列 ORF" }).click();
  await page.getByText("已载入 5 / 5 个 ORF").waitFor();
  await page.getByRole("combobox", { name: "每屏长度" }).selectOption("1200");
  await page
    .getByRole("button", { name: "3′ 剪接受体 · 754 · + 链", exact: true })
    .click();
  await page
    .getByRole("region", { name: "特征详情" })
    .getByText("chr7:290,653", { exact: true })
    .waitFor();
  const promoterToggle = page.getByRole("checkbox", {
    name: "启动子候选窗口 · 1",
  });
  await promoterToggle.uncheck();
  check(
    (await page.getByRole("button", { name: /^启动子候选窗口 ·/ }).count()) ===
      0,
    "Legend did not hide promoter.",
  );
  await promoterToggle.check();
  await confirmNoOverflow(1440);
  await confirmNoOverflow(960);

  await clickNav("序列分析");
  await page
    .getByRole("textbox", { name: "DNA / RNA 序列" })
    .fill("ACGT".repeat(25_000));
  await page.getByRole("button", { name: "开始分析" }).click();
  await page
    .getByRole("region", { name: "基础统计" })
    .getByText("100,000 nt", { exact: true })
    .waitFor();
  await clickNav("结果可视化");
  await page.getByRole("combobox", { name: "每屏长度" }).selectOption("1200");
  await page.getByRole("spinbutton", { name: "序列位置" }).fill("100000");
  await page.getByRole("button", { name: "跳转" }).click();
  await page
    .getByText("序列 98,801–100,000 / 100,000 nt", { exact: true })
    .waitFor();
  const visible = page.getByRole("region", { name: "当前区段原始序列" });
  check(
    (await visible.locator("code").count()) === 20,
    "The long-sequence view rendered more than one window.",
  );
  check(
    await page.getByRole("button", { name: "下一段" }).isDisabled(),
    "End of sequence was not clamped.",
  );
  await confirmNoOverflow(960);
  check(pageErrors.length === 0, pageErrors.join("\n"));
  return `Core workflow smoke passed on ${page.context().browser().version()}.`;
}
