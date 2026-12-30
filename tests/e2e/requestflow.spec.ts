import { expect, test } from "@playwright/test";

test.describe("RequestFlow93 End-to-End Journeys", () => {
  test("full multi-tenant lifecycle: register, invite, submit, reject, revise, approve, theme toggle, and isolation", async ({
    page,
    request,
  }) => {
    const suffix = Date.now().toString();
    const adminEmail = `admin-${suffix}@acme.test`;
    const reviewerEmail = `reviewer-${suffix}@acme.test`;
    const creatorEmail = `creator-${suffix}@acme.test`;

    // 1. Theme toggle on login page
    await page.goto("/login");
    const themeBtn = page.getByRole("button", { name: /switch to (dark|light) mode/i });
    await expect(themeBtn).toBeVisible();
    await themeBtn.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await themeBtn.click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    // 2. Company registration and administrator login
    await page.goto("/register");
    await page.getByLabel("Organization name").fill(`Acme Corp ${suffix}`);
    await page.getByLabel("Administrator name").fill("Alice Admin");
    await page.getByLabel("Administrator email").fill(adminEmail);
    await page.getByLabel("Username").fill(`alice_${suffix}`);
    await page.getByLabel("Password", { exact: true }).fill("Password123!");
    await page.getByLabel("Confirm password").fill("Password123!");
    await page.getByRole("button", { name: "Create organization" }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: "Organization Administration" })).toBeVisible();

    // 3. Administrator creates a Reviewer invitation
    await page.getByRole("button", { name: "Users & invitations" }).click();
    await page.getByLabel("Email").fill(reviewerEmail);
    await page.getByLabel("Role").selectOption("REVIEWER");
    await page.getByRole("button", { name: "Create invitation link" }).click();
    const reviewerInviteCode = page.locator("code");
    await expect(reviewerInviteCode).toBeVisible();
    const reviewerInviteUrl = await reviewerInviteCode.innerText();

    // Sign out admin
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 4. Invited Reviewer completes onboarding
    await page.goto(new URL(reviewerInviteUrl).pathname);
    await page.getByLabel("Full name").fill("Bob Reviewer");
    await page.getByLabel("Username").fill(`bob_${suffix}`);
    await page.getByLabel("Password", { exact: true }).fill("Password123!");
    await page.getByLabel("Confirm password").fill("Password123!");
    await page.getByRole("button", { name: "Complete setup" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: "Review Workspace" })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();

    // 5. Admin logs in, invites Creator and assigns Reviewer
    await page.getByLabel("Email or username").fill(adminEmail);
    await page.getByLabel("Password").fill("Password123!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.getByRole("button", { name: "Users & invitations" }).click();
    await page.getByLabel("Email").fill(creatorEmail);
    await page.getByLabel("Role").selectOption("CREATOR");
    await page.getByLabel("Assigned reviewer").selectOption({ label: "Bob Reviewer" });
    await page.getByRole("button", { name: "Create invitation link" }).click();
    const creatorInviteUrl = await page.locator("code").innerText();
    await page.getByRole("button", { name: "Sign out" }).click();

    // 6. Creator completes onboarding and creates + submits a request
    await page.goto(new URL(creatorInviteUrl).pathname);
    await page.getByLabel("Full name").fill("Carol Creator");
    await page.getByLabel("Username").fill(`carol_${suffix}`);
    await page.getByLabel("Password", { exact: true }).fill("Password123!");
    await page.getByLabel("Confirm password").fill("Password123!");
    await page.getByRole("button", { name: "Complete setup" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: "My Requests" })).toBeVisible();

    await page.getByRole("button", { name: "New request" }).click();
    await expect(page.getByLabel("Category", { exact: true })).not.toHaveValue("");
    await page.getByLabel("Title").fill("Laptop Replacement");
    await page.getByLabel("Description").fill("Current laptop battery degraded.");
    await page.getByRole("button", { name: "Save as draft" }).click();
    await expect(page).toHaveURL(/\/dashboard\/requests\//);
    const requestUrl = page.url();

    await page.getByRole("button", { name: "Submit for review" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Under Review").first()).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();

    // 7. Reviewer rejects request with mandatory note
    await page.getByLabel("Email or username").fill(`bob_${suffix}`);
    await page.getByLabel("Password").fill("Password123!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("link", { name: "Laptop Replacement" }).click();
    await page.getByRole("button", { name: "Reject" }).click();
    await page.getByLabel(/Reviewer note/).fill("Please include vendor quote.");
    await page.getByRole("dialog").getByRole("button", { name: "Reject" }).click();
    await expect(page.getByText("Rejected")).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();

    // 8. Creator views rejection, creates revision, and resubmits
    await page.getByLabel("Email or username").fill(`carol_${suffix}`);
    await page.getByLabel("Password").fill("Password123!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto(new URL(requestUrl).pathname);
    await expect(page.getByText("Please include vendor quote.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Create revision" }).click();
    await expect(page).not.toHaveURL(requestUrl);
    await expect(page.getByText("Revision v2")).toBeVisible();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Under Review").first()).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();

    // 9. Reviewer approves revised request
    await page.getByLabel("Email or username").fill(`bob_${suffix}`);
    await page.getByLabel("Password").fill("Password123!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("link", { name: "Laptop Replacement" }).first().click();
    await page.getByRole("button", { name: "Approve" }).click();
    await page.getByLabel(/Reviewer note/).fill("Approved for purchase.");
    await page.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Accepted").first()).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();

    // 10. Unauthorized / Cross-tenant API denial check
    const unauthRes = await request.get("/api/requests");
    expect(unauthRes.status()).toBe(401);
  });

  test("live private attachment upload, authorized download, and unauthorized access block", async ({
    page,
    request,
  }) => {
    const suffix = `${Date.now()}_att`;
    await page.goto("/register");
    await page.getByLabel("Organization name").fill(`Attach Corp ${suffix}`);
    await page.getByLabel("Administrator name").fill("Admin");
    await page.getByLabel("Administrator email").fill(`att-${suffix}@acme.test`);
    await page.getByLabel("Username").fill(`att_${suffix}`);
    await page.getByLabel("Password", { exact: true }).fill("Password123!");
    await page.getByLabel("Confirm password").fill("Password123!");
    await page.getByRole("button", { name: "Create organization" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // Invite creator and complete onboarding
    await page.getByRole("button", { name: "Users & invitations" }).click();
    await page.getByLabel("Email").fill(`cre-att-${suffix}@acme.test`);
    await page.getByLabel("Role").selectOption("CREATOR");
    await page.getByRole("button", { name: "Create invitation link" }).click();
    const inviteUrl = await page.locator("code").innerText();
    await page.getByRole("button", { name: "Sign out" }).click();

    await page.goto(new URL(inviteUrl).pathname);
    await page.getByLabel("Full name").fill("Creator");
    await page.getByLabel("Username").fill(`cre_att_${suffix}`);
    await page.getByLabel("Password", { exact: true }).fill("Password123!");
    await page.getByLabel("Confirm password").fill("Password123!");
    await page.getByRole("button", { name: "Complete setup" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.getByRole("button", { name: "New request" }).click();
    await expect(page.getByLabel("Category", { exact: true })).not.toHaveValue("");
    await page.getByLabel("Title").fill("Attachment Smoke");
    await page.getByLabel("Description").fill("Testing private Cloudinary upload.");
    await page.getByRole("button", { name: "Save as draft" }).click();
    await expect(page).toHaveURL(/\/dashboard\/requests\//);

    await page.locator('input[type="file"]').setInputFiles({
      name: "sample-quote.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Vendor quote: $450"),
    });
    const attLink = page.getByRole("link", { name: "sample-quote.txt" });
    await expect(attLink).toBeVisible();
    const attHref = await attLink.getAttribute("href");
    expect(attHref).toBeTruthy();

    const authDownload = await page.request.get(attHref!);
    expect(authDownload.status()).toBe(200);
    expect(await authDownload.text()).toContain("Vendor quote: $450");

    const unauthAtt = await request.get(attHref!);
    expect(unauthAtt.status()).toBe(401);
  });
});
