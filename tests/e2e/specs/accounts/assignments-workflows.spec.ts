import {
  test,
  expect,
  bootstrapManager,
  createUser,
  csrfWrite,
  login,
  signIn,
} from "../../fixtures";
import { createMember } from "../../helpers/accounts";

test.use({ ignoreHTTPSErrors: true });

test("account details hide the Members pane while the application has no Members", async ({
  page,
  request,
  instance,
}) => {
  const manager = bootstrapManager(instance);
  await login(request, manager);
  const accountResponse = await csrfWrite(request, "POST", "/api/accounts", {
    name: "Solo account",
  });
  const account = await accountResponse.json();

  await signIn(page, manager, `/accounts/${account.id}`);
  await expect(page.getByRole("heading", { name: "Solo account" })).toBeVisible();
  await expect(page.locator("app-account-members")).toBeHidden();
  await expect(page.locator("#account-details-members-panel")).toBeHidden();
});

test("managers manage assigned Members from account details while Members cannot see the pane", async ({
  page,
  request,
  browser,
  instance,
}) => {
  const manager = bootstrapManager(instance);
  await login(request, manager);

  const accountResponse = await csrfWrite(request, "POST", "/api/accounts", {
    name: "Family account",
  });
  expect(accountResponse.status()).toBe(201);
  const account = await accountResponse.json();
  const member = await createMember(request);
  await login(request, manager);
  const users = await (await request.get("/api/users")).json();
  const memberProfile = users.find(
    (entry: { user: { username: string } }) =>
      entry.user.username === member.username,
  ).user;

  const disabled = await createUser(
    request,
    "reader-disabled",
    "Reader",
    "Member",
  );
  expect(
    (
      await csrfWrite(request, "PUT", `/api/users/${disabled.profile.id}`, {
        displayName: "Reader",
        role: "Member",
        isActive: false,
      })
    ).status(),
  ).toBe(204);

  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page, manager, `/accounts/${account.id}`);

  const panel = page.locator("#account-details-members-panel");
  await expect(page.locator("#account-details-members-empty")).toHaveText(
    "No Members assigned",
  );
  await expect(page.locator("#account-details-members-assign")).toHaveText(
    "Assign member",
  );

  const actionPlacement = await page
    .locator("#account-details-members-assign")
    .evaluate((button) => {
      const panel = button.closest("section")!.getBoundingClientRect();
      const title = button
        .closest("section")!
        .querySelector("h2")!
        .getBoundingClientRect();
      const action = button.getBoundingClientRect();

      return {
        titleLeft: title.left,
        titleRight: title.right,
        actionLeft: action.left,
        actionRight: action.right,
        panelRight: panel.right,
      };
    });

  expect(actionPlacement.actionLeft).toBeGreaterThan(actionPlacement.titleLeft);
  expect(actionPlacement.actionRight).toBeGreaterThan(
    actionPlacement.titleRight,
  );
  expect(actionPlacement.actionRight).toBeLessThan(actionPlacement.panelRight);

  await page.locator("#account-details-members-assign").click();

  const dialog = page.locator("#account-details-members-dialog");
  await expect(dialog).toHaveAccessibleName("Assign Members to Family account");

  const activeOption = dialog.locator(
    `[data-testid="account-details-member-option"][value="${memberProfile.id}"]`,
  );
  const disabledOption = dialog.locator(
    `[data-testid="account-details-member-option"][value="${disabled.profile.id}"]`,
  );
  await expect(activeOption).toBeVisible();
  await expect(disabledOption).toBeVisible();
  await expect(dialog.getByText("Inactive", { exact: true })).toBeVisible();
  await disabledOption.check();

  const assignmentPath = `**/api/users/${disabled.profile.id}/account-assignments`;
  await page.route(assignmentPath, async (route) => {
    if (route.request().method() === "PUT") {
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      await route.abort("failed");
    } else {
      await route.continue();
    }
  });

  await page.locator("#account-details-members-save").click();
  await expect(
    page.locator("#account-details-members-dialog-error"),
  ).toContainText("The save could not be confirmed.");
  await expect(disabledOption).toBeChecked();
  await expect(page.locator("#account-details-members-save")).toBeDisabled();

  await page.unroute(assignmentPath);
  await page.locator("#account-details-members-reload").click();
  await expect(disabledOption).toBeChecked();
  await expect(page.locator("#account-details-members-save")).toBeEnabled();
  await page.locator("#account-details-members-save").click();
  await expect(dialog).not.toBeVisible();

  const disabledRow = page.locator(
    '[data-testid="account-detail-member"][data-username="reader-disabled"]',
  );
  await expect(disabledRow).toContainText("Reader (reader-disabled)");
  await disabledRow.getByTestId("account-detail-member-remove").click();

  const removeDialog = page.locator("#account-details-member-remove-dialog");
  await expect(removeDialog).toHaveAccessibleName(
    "Remove Reader (reader-disabled) from this account",
  );
  await expect(
    page.locator("#account-details-member-remove-confirmation"),
  ).toHaveText(
    "Remove Reader (reader-disabled) from Family account? They will lose access immediately.",
  );
  await page.locator("#account-details-member-remove-cancel").click();
  await expect(removeDialog).not.toBeVisible();
  await expect(disabledRow).toBeVisible();

  await disabledRow.getByTestId("account-detail-member-remove").click();
  await page.locator("#account-details-member-remove-confirm").click();
  await expect(disabledRow).toHaveCount(0);
  await expect(page.locator("#account-details-members-empty")).toHaveText(
    "No Members assigned",
  );

  await page.locator("#account-details-members-assign").click();
  await dialog
    .locator(
      `[data-testid="account-details-member-option"][value="${memberProfile.id}"]`,
    )
    .check();
  await page.locator("#account-details-members-save").click();
  await expect(
    page.locator(
      '[data-testid="account-detail-member"][data-username="reader"]',
    ),
  ).toBeVisible();

  const memberContext = await browser.newContext({
    ...test.info().project.use,
    baseURL: instance.origin,
    ignoreHTTPSErrors: true,
  });

  try {
    const memberPage = await memberContext.newPage();
    memberPage.on("pageerror", (error) => errors.push(error.message));
    await signIn(memberPage, member, `/accounts/${account.id}`);

    await expect(memberPage.locator("#account-details-title")).toHaveText(
      "Family account",
    );
    await expect(
      memberPage.locator("#account-details-no-opening"),
    ).toBeVisible();
    await expect(
      memberPage.locator("#account-details-members-panel"),
    ).toHaveCount(0);
    await expect(
      memberPage.locator("#account-details-members-assign"),
    ).toHaveCount(0);
    await expect(memberPage.locator("app-account-details")).not.toContainText(
      "Reader",
    );
    expect((await memberPage.request.get("/api/users")).status()).toBe(403);
  } finally {
    await memberContext.close();
  }

  expect(errors).toEqual([]);
});

test("account Member loading and assignment failures can be recovered after concurrent changes", async ({
  page,
  request,
  instance,
}) => {
  const manager = bootstrapManager(instance);
  await login(request, manager);

  const accountResponse = await csrfWrite(request, "POST", "/api/accounts", {
    name: "Assignment recovery",
  });
  const account = await accountResponse.json();
  const roleChange = await createUser(
    request,
    "reader-role-change",
    "Role change",
    "Member",
  );
  const accountRemoval = await createUser(
    request,
    "reader-account-removal",
    "Account removal",
    "Member",
  );
  await login(request, manager);

  await page.route("**/api/users", (route) =>
    route.request().method() === "GET"
      ? route.abort("failed")
      : route.continue(),
  );
  await signIn(page, manager, `/accounts/${account.id}`);
  await expect(page.locator("#account-details-members-error")).toContainText(
    "Assigned Members could not be loaded.",
  );

  await page.unroute("**/api/users");
  await page.locator("#account-details-members-retry").click();
  await expect(page.locator("#account-details-members-empty")).toBeVisible();

  await page.locator("#account-details-members-assign").click();
  const dialog = page.locator("#account-details-members-dialog");
  const roleOption = dialog.locator(
    `[data-testid="account-details-member-option"][value="${roleChange.profile.id}"]`,
  );
  await roleOption.check();

  expect(
    (
      await csrfWrite(request, "PUT", `/api/users/${roleChange.profile.id}`, {
        displayName: "Role change",
        role: "Manager",
        isActive: true,
      })
    ).status(),
  ).toBe(204);

  await page.locator("#account-details-members-save").click();
  await expect(
    page.locator("#account-details-members-dialog-error"),
  ).toContainText("Accounts can only be assigned to Members.");
  await expect(roleOption).toBeChecked();
  await expect(page.locator("#account-details-members-save")).toBeDisabled();

  await page.locator("#account-details-members-reload").click();
  const accountOption = dialog.locator(
    `[data-testid="account-details-member-option"][value="${accountRemoval.profile.id}"]`,
  );
  await expect(accountOption).toBeVisible();
  await accountOption.check();
  expect(
    (
      await csrfWrite(request, "DELETE", `/api/accounts/${account.id}`, {})
    ).status(),
  ).toBe(204);

  await page.locator("#account-details-members-save").click();
  await expect(
    page.locator("#account-details-members-dialog-error"),
  ).toContainText("This account is no longer available for assignment.");
  await expect(accountOption).toBeChecked();
  await expect(page.locator("#account-details-members-save")).toBeDisabled();

  await page.goto("/administration");
  await expect(page.locator("#administration-tab-users")).toBeVisible();
  await expect(page.locator("#administration-tab-assignments")).toHaveCount(0);
});

test("German assignment dialog remains usable in dark mode", async ({
  page,
  request,
  instance,
}) => {
  const manager = bootstrapManager(instance);
  await login(request, manager);

  const accountResponse = await csrfWrite(request, "POST", "/api/accounts", {
    name: "Taschengeld",
  });
  const account = await accountResponse.json();
  const member = await createUser(request, "leser", "Leser", "Member");

  await signIn(page, manager, `/accounts/${account.id}`);
  expect(
    (
      await csrfWrite(page.request, "PUT", "/api/auth/language", {
        language: "de",
      })
    ).status(),
  ).toBe(204);
  expect(
    (
      await csrfWrite(page.request, "PUT", "/api/auth/theme", {
        theme: "dark",
      })
    ).status(),
  ).toBe(204);
  await page.reload();

  await expect(page.locator("#account-details-members-title")).toHaveText(
    "Mitglieder",
  );
  await page.locator("#account-details-members-assign").click();

  const dialog = page.locator("#account-details-members-dialog");
  await expect(dialog).toHaveAccessibleName(
    "Mitglieder für Taschengeld zuweisen",
  );
  const memberOption = dialog.locator(
    `[data-testid="account-details-member-option"][value="${member.profile.id}"]`,
  );
  await memberOption.check();

  const assignmentPath = `**/api/users/${member.profile.id}/account-assignments`;
  await page.route(assignmentPath, (route) =>
    route.request().method() === "PUT"
      ? route.abort("failed")
      : route.continue(),
  );
  await page.locator("#account-details-members-save").click();
  await expect(
    page.locator("#account-details-members-dialog-error"),
  ).toContainText("Das Speichern konnte nicht bestätigt werden.");
  await expect(memberOption).toBeChecked();
  await expect(page.locator("#account-details-members-reload")).toHaveText(
    "Neu laden",
  );

  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("account-members-de-dark.png"),
  });
});
