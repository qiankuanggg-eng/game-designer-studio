import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const axe = async (page: import("@playwright/test").Page, where: string) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${where} ${v.id}: ${v.nodes[0]?.target.join(" ")} ${v.nodes[0]?.any[0]?.message ?? ""}`)).toEqual([]);
};

test("language switch: Chinese UI and sample, persists across reload, never rewrites saved data", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  // Switch to Chinese; focus returns to the switch after the view tree re-renders.
  await page.getByTestId("language-switch").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.getByTestId("language-switch")).toBeFocused();
  await expect(page.getByRole("link", { name: "工作区", exact: true })).toBeVisible();

  // A sample created while Chinese is active uses Chinese names; numbers are the same.
  await page.getByRole("button", { name: "打开示例项目" }).first().click();
  await expect(page.getByRole("heading", { name: "总览", exact: true })).toBeVisible();
  await axe(page, "zh dashboard");
  await page.getByRole("link", { name: "角色", exact: true }).click();
  await expect(page.getByRole("button", { name: "选择 铁卫" })).toBeVisible();
  await page.getByRole("button", { name: "选择 铁卫" }).click();
  const inspector = page.getByRole("complementary", { name: "检查器" });
  await expect(inspector.getByLabel("生命值", { exact: true })).toHaveValue("1300");

  // Translated validation message.
  await inspector.getByLabel("生命值", { exact: true }).fill("0");
  await inspector.getByLabel("生命值", { exact: true }).blur();
  await expect(inspector.getByText("生命值必须大于 0。")).toBeVisible();
  await page.keyboard.press("Control+Z");
  await axe(page, "zh characters");

  // Combat Lab in Chinese: run a small batch and read the results.
  await page.getByRole("link", { name: "战斗实验室", exact: true }).click();
  await page.getByRole("radio", { name: "100" }).click();
  await page.getByRole("button", { name: /运行 100 场/ }).click();
  await expect(page.getByText("已完成 100 场战斗。")).toBeVisible();
  await expect(page.getByRole("table", { name: "胜率与平局率，附 95% Wilson 区间" })).toBeVisible();
  await axe(page, "zh combat");

  // Language choice persists across reload.
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.getByRole("heading", { name: "战斗实验室", exact: true })).toBeVisible();

  // Switching back changes the interface only — the saved project keeps its Chinese names.
  await page.getByTestId("language-switch").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("link", { name: "Characters", exact: true }).click();
  await expect(page.getByRole("button", { name: "Select 铁卫" })).toBeVisible();
});
