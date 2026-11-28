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
  await expect(page.getByRole("link", { name: /Characters\s*8/ })).toBeVisible(); // 7 sample characters + the new one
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

for (const path of ["/#/workspace", "/#/dashboard", "/#/characters/sample-char-assassin", "/#/skills/sample-skill-heartpiercer", "/#/combat", "/#/analytics", "/#/versions", "/#/settings"]) {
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

test("M3: hints use only designer targets; versions diff and A/B on a shared seed; CSV export", async ({ page }) => {
  const pick = async (label: string, option: string) => {
    await page.getByLabel(label, { exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };
  await page.goto("/");
  await page.getByRole("button", { name: "Open sample project" }).first().click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await page.goto("/#/combat");
  await pick("Side A", "Guardian");
  await pick("Side B", "Assassin");
  await page.getByLabel("Master seed").fill("2026");
  await page.getByRole("button", { name: /Run 1,000 battles/ }).click();
  await expect(page.getByText(/^n = 1,000/)).toBeVisible();
  await page.getByRole("button", { name: "Open in Analytics" }).click();

  // No target → no judgement.
  const hints = page.getByRole("complementary", { name: "Balance targets" });
  await expect(hints.getByText("50% is not assumed to be optimal")).toBeVisible();
  await page.getByLabel("Min win rate (%)").fill("55");
  await page.getByLabel("Max win rate (%)").fill("70");
  await page.getByRole("button", { name: "Save target" }).click();
  await expect(hints.getByText(/Off target/)).toBeVisible();
  await expect(hints.getByText(/Based on: Guardian win rate .*matchup target 55\.0%–70\.0%/)).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV" }).click();
  expect((await download).suggestedFilename()).toBe("guardian-vs-assassin-seed2026.csv");

  // Save a version, change Guardian, diff + A/B.
  await page.goto("/#/versions");
  await page.getByLabel("Label").fill("baseline");
  await page.getByRole("button", { name: "Save version" }).click();
  await page.goto("/#/characters/sample-char-guardian");
  await page.getByRole("complementary", { name: "Inspector" }).getByLabel("Defense", { exact: true }).fill("45");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.goto("/#/versions");
  await expect(page.getByRole("region", { name: "Differences" }).getByText("defense:")).toBeVisible();
  await pick("Side A", "Guardian");
  await pick("Side B", "Assassin");
  await page.getByLabel("Master seed (shared)").fill("2026");
  await page.getByRole("button", { name: "Run A/B" }).click();
  const cmp = page.getByRole("region", { name: "Comparison" });
  await expect(cmp).toBeVisible({ timeout: 30_000 });
  // Version A reproduces the earlier run exactly (same seed, same inputs).
  await expect(cmp.getByRole("row", { name: /Guardian win rate/ })).toContainText("100.0%");
  await expect(cmp.getByText(/difference is likely real/).first()).toBeVisible();

  // Accessibility with real data: tables, charts, hints, diff and comparison.
  for (const view of ["/#/versions", "/#/analytics", "/#/combat"]) {
    await page.goto(view);
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${view} ${v.id}: ${v.nodes[0]?.target.join(" ")} ${v.nodes[0]?.any[0]?.message ?? ""}`)).toEqual([]);
  }
});

test("M4: equip gear, run an encounter, read the difficulty curve and economy; deleting equipped gear asks first", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open sample project" }).first().click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  // Baseline encounter run (no gear) with a fixed seed.
  await page.goto("/#/encounters");
  await page.getByLabel("Master seed").fill("20261127");
  await page.getByRole("button", { name: /Run 1,000 encounters/ }).click();
  const results = page.getByLabel("Encounter results");
  await expect(results).toBeVisible({ timeout: 30_000 });
  await expect(results.getByRole("row", { name: /The Bodyguard/ })).toContainText("0.0%");

  // Equip Iron Vambraces on the hero → effective stats shown → encounter improves.
  await page.goto("/#/characters/sample-char-swordsman");
  const inspector = page.getByRole("complementary", { name: "Inspector" });
  await inspector.getByRole("combobox", { name: "Equip an item" }).click();
  await page.getByRole("option", { name: /Iron Vambraces/ }).click();
  await expect(inspector.getByLabel("Effective stats with equipment")).toContainText("35 → 50");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.goto("/#/encounters");
  await page.getByLabel("Master seed").fill("20261127");
  await page.getByRole("button", { name: /Run 1,000 encounters/ }).click();
  await expect(page.getByRole("button", { name: /seed 20261127/ })).toHaveCount(2, { timeout: 30_000 });
  // With +15 defense the boss becomes beatable: full-clear rate goes from 0% to well above 10%.
  const fullClear = page.getByLabel("Encounter results").locator("dl > div").first();
  await expect(fullClear).toContainText("Full clear");
  const clearPct = Number(/Full clear([\d.]+)%/.exec((await fullClear.textContent()) ?? "")?.[1]);
  expect(clearPct).toBeGreaterThan(10);

  // Economy is computed from the saved run.
  await page.goto("/#/economy");
  await expect(page.getByRole("heading", { name: "Sources — wave rewards" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Iron Vambraces/ })).toContainText("120g");

  // Deleting an equipped item lists who has it.
  await page.goto("/#/equipment/sample-item-iron-vambraces");
  await page.getByRole("button", { name: "Delete Iron Vambraces" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("equipped by Swordsman");
  await page.getByRole("button", { name: "Cancel" }).click();

  for (const view of ["/#/encounters", "/#/economy", "/#/equipment/sample-item-iron-vambraces", "/#/characters/sample-char-swordsman", "/#/dashboard"]) {
    await page.goto(view);
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${view} ${v.id}: ${v.nodes[0]?.target.join(" ")} ${v.nodes[0]?.any[0]?.message ?? ""}`)).toEqual([]);
  }
});

test("undo / redo: keyboard and buttons restore a deleted character with its data, and persist", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open sample project" }).first().click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await page.goto("/#/characters/sample-char-bandit");
  await expect(page.getByTestId("undo")).toBeDisabled();
  await page.getByRole("button", { name: "Delete Bandit" }).click();
  await page.getByRole("button", { name: "Delete character" }).click();
  await expect(page.getByRole("button", { name: "Select Bandit" })).toHaveCount(0);
  await expect(page.getByTestId("undo")).toHaveAccessibleName("Undo: Delete character “Bandit”");

  // Keyboard undo (focus outside text fields).
  await page.getByRole("heading", { name: "Characters", exact: true }).click();
  await page.keyboard.press("Control+z");
  await expect(page.getByRole("button", { name: "Select Bandit" })).toBeVisible();
  await expect(page.getByText("Undid: Delete character “Bandit”")).toBeVisible();

  // Redo via button, then undo again and confirm it survives a reload.
  await page.getByTestId("redo").click();
  await expect(page.getByRole("button", { name: "Select Bandit" })).toHaveCount(0);
  await page.getByTestId("undo").click();
  await expect(page.getByRole("button", { name: "Select Bandit" })).toBeVisible();
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.reload();
  await expect(page.getByRole("button", { name: "Select Bandit" })).toBeVisible();
  // History itself is not persisted across reloads (documented).
  await expect(page.getByTestId("undo")).toBeDisabled();
});
