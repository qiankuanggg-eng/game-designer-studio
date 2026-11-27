import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("open sample → new character → bind skill → reload → data persists", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "No projects yet" })).toBeVisible();

  // Open the sample project.
  await page.getByRole("button", { name: "Open sample project" }).first().click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Demo data · editable").first()).toBeVisible();

  // New character.
  await page.getByRole("link", { name: "Characters", exact: true }).click();
  await page.getByRole("button", { name: "New character" }).click();
  const inspector = page.getByRole("complementary", { name: "Inspector" });
  const name = inspector.getByLabel("Name", { exact: true });
  await name.fill("Wandering Monk");
  await inspector.getByLabel("HP", { exact: true }).fill("1200");

  // Bind two skills, then raise the second to priority 1.
  await inspector.getByRole("combobox", { name: "Add a skill" }).click();
  await page.getByRole("option", { name: /Flowing River Cut/ }).click();
  await inspector.getByRole("combobox", { name: "Add a skill" }).click();
  await page.getByRole("option", { name: /Iron Mountain Strike/ }).click();
  await inspector.getByRole("button", { name: "Move Iron Mountain Strike up" }).click();
  await expect(inspector.getByTestId("assigned-skill")).toHaveText([/Iron Mountain Strike/, /Flowing River Cut/]);

  // Wait for autosave, then reload.
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.reload();

  // Data is restored: project re-opened, character present with skills in order.
  await expect(page.getByRole("button", { name: "Select Wandering Monk" })).toBeVisible();
  await page.getByRole("button", { name: "Select Wandering Monk" }).click();
  await expect(inspector.getByLabel("HP", { exact: true })).toHaveValue("1200");
  await expect(inspector.getByTestId("assigned-skill")).toHaveText([/Iron Mountain Strike/, /Flowing River Cut/]);

  // Dashboard reflects real data.
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page.getByRole("link", { name: /Characters\s*5/ })).toBeVisible();
});

test("referenced skill delete lists characters and removes references", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open sample project" }).first().click();
  await page.getByRole("link", { name: "Skills", exact: true }).click();
  await page.getByRole("button", { name: "Select Shadow Needle" }).click();
  await page.getByRole("button", { name: "Delete Shadow Needle" }).click();
  await expect(page.getByTestId("delete-refs")).toHaveText(/Assassin/);
  await page.getByRole("button", { name: "Remove from characters & delete" }).click();
  await expect(page.getByRole("button", { name: "Select Shadow Needle" })).toHaveCount(0);
  await page.getByRole("link", { name: "Characters", exact: true }).click();
  await page.getByRole("button", { name: "Select Assassin" }).click();
  await expect(page.getByTestId("assigned-skill")).toHaveText([/Heartpiercer/]);
});

test("keyboard: skip link, nav and row selection work without a mouse", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open sample project" }).first().click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await page.goto("/#/characters");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Characters", exact: true })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.getByRole("button", { name: "Select Assassin" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("button", { name: "Select Bandit" })).toBeFocused();
  await expect(page.getByRole("complementary", { name: "Inspector" }).getByLabel("Name", { exact: true })).toHaveValue("Bandit");
});

for (const path of ["/#/workspace", "/#/dashboard", "/#/characters/sample-char-assassin", "/#/skills/sample-skill-heartpiercer", "/#/combat", "/#/settings"]) {
  test(`axe: no WCAG A/AA violations on ${path}`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open sample project" }).first().click();
    await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
    await page.goto(path);
    await page.waitForTimeout(300);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s) — ${v.nodes[0]?.target.join(" ")}`);
    expect(summary).toEqual([]);
  });
}

test("export then import: conflict asks first; Cancel changes nothing; copy keeps both", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open sample project" }).first().click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const file = await (await download).path();
  expect((await download).suggestedFilename()).toBe("dark-wuxia-sample.gds.json");

  await page.getByTestId("import-input").first().setInputFiles(file);
  await expect(page.getByRole("heading", { name: "This project already exists" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("link", { name: "Workspace", exact: true }).click();
  await expect(page.getByRole("list", { name: "Projects" }).getByRole("listitem")).toHaveCount(1);

  await page.getByTestId("import-input").first().setInputFiles(file);
  await page.getByRole("button", { name: "Import as copy" }).click();
  await page.getByRole("link", { name: "Workspace", exact: true }).click();
  await expect(page.getByRole("list", { name: "Projects" }).getByRole("listitem")).toHaveCount(2);

  await page.getByTestId("import-input").first().setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from('{"schemaVersion":99}') });
  await expect(page.getByRole("heading", { name: "Can't import this file" })).toBeVisible();
  await expect(page.getByText(/schema version 99/)).toBeVisible();
});

test("Combat Lab: seeded run is reproducible, replayable, and cancel marks results incomplete", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open sample project" }).first().click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByRole("heading", { name: "Combat Lab", exact: true })).toBeVisible();

  // Same seed twice → identical win counts.
  const counts: string[] = [];
  for (let i = 0; i < 2; i++) {
    await page.getByLabel("Master seed").fill("777");
    await page.getByRole("button", { name: /Run 1,000 battles/ }).click();
    await expect(page.getByText(/^n = 1,000 · seed 777/)).toBeVisible();
    counts.push((await page.getByRole("row", { name: /Swordsman win rate/ }).textContent()) ?? "");
  }
  expect(counts[0]).toBe(counts[1]);
  await expect(page.getByRole("complementary", { name: "Run history" }).getByRole("listitem")).toHaveCount(2);

  // Replay shows an event log.
  await page.getByRole("button", { name: "Replay", exact: true }).click();
  await expect(page.getByRole("table", { name: "Battle event log" })).toBeVisible();

  // Same character on both sides is refused with a readable error.
  await page.getByLabel("Side A").click();
  await page.getByRole("option", { name: "Guardian", exact: true }).click();
  await page.getByLabel("Side B").click();
  await page.getByRole("option", { name: "Guardian", exact: true }).click();
  await page.getByRole("button", { name: /Run 1,000 battles/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Pick two different characters" })).toBeVisible();

  // Guardian vs its duplicate: flat defense makes basic hits deal 1, so battles are long and cancel lands mid-run.
  await page.getByRole("link", { name: "Characters", exact: true }).click();
  await page.getByRole("button", { name: "Select Guardian" }).click();
  await page.getByRole("button", { name: "Duplicate Guardian" }).click();
  await page.getByRole("link", { name: "Combat Lab", exact: true }).click();
  await page.getByLabel("Side A").click();
  await page.getByRole("option", { name: "Guardian", exact: true }).click();
  await page.getByLabel("Side B").click();
  await page.getByRole("option", { name: "Guardian (copy)" }).click();
  await page.getByRole("radio", { name: "10,000" }).click();
  await page.getByRole("button", { name: /Run 10,000 battles/ }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText(/Incomplete run — cancelled/)).toBeVisible();
  await expect(page.getByText("incomplete", { exact: false }).first()).toBeVisible();
});
