const { test } = require("node:test");
const assert = require("node:assert/strict");
const handler = require("../api/partner-contact");

async function request(body) {
  const headers = {
    host: "partners.awnbeat.com",
    origin: "https://partners.awnbeat.com",
    "content-type": "application/json",
    "x-real-ip": "127.0.0.1",
  };
  const response = {
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    end(html) {
      this.html = html;
    },
  };
  await handler({ method: body ? "POST" : "GET", headers, body }, response);
  return response;
}

test("only authorized contacts with social profiles and shipping reach the inbox", async (t) => {
  const passcode = "shared-test-passcode";
  const contact = {
    passcode,
    website: "",
    organization: "Test Club",
    name: "Test Host",
    email: "test@example.org",
    social_platform: "Instagram",
    social_url: "https://www.instagram.com/exampleclub/",
    shipping_address: {
      recipient: "Test Host",
      line1: "100 Test Way",
      city: "Dallas",
      region: "TX",
      postal_code: "75201",
      country: "US",
    },
  };
  const queue = t.mock.method(globalThis, "fetch", async () =>
    Response.json(true),
  );
  process.env.AWN_PARTNER_INTAKE = JSON.stringify({
    ref: "a".repeat(20),
    key: "test-key",
    public: "test-public",
  });
  delete process.env.AWN_PARTNER_PASSCODE;
  assert.equal((await request(contact)).code, 503);
  process.env.AWN_PARTNER_PASSCODE = passcode;
  const gate = await request();
  assert.match(gate.html, /<header class="contact-brand">/);
  assert.match(gate.html, /<div class="partner-atmosphere" aria-hidden="true"><\/div>/);
  assert.match(gate.html, /Partner passcode/);
  assert.match(gate.html, /Use the private access code from Awnbeat to sign in/);
  assert.doesNotMatch(
    gate.html,
    /shipping_recipient|ach_requested|shared-test-passcode/,
  );
  for (const invalid of [null, undefined, "", "wrong", 123]) {
    assert.equal(
      (await request({ action: "unlock", passcode: invalid })).code,
      403,
    );
    assert.equal((await request({ ...contact, passcode: invalid })).code, 403);
  }
  const fields = await request({ action: "unlock", passcode });
  assert.equal(fields.code, 200);
  assert.doesNotMatch(fields.html, /ACH payouts|ach_requested|after approval/);
  assert.match(fields.html, /name="shipping_recipient" required/);
  assert.match(fields.html, /name="phone"[^>]+aria-describedby="phone-hint"/);
  assert.match(fields.html, /proposal notifications by text message \(SMS\) as well as email/);
  assert.doesNotMatch(fields.html, /Group information|average_group_size|active_members/);
  assert.match(fields.html, /name="social_platform" required/);
  assert.match(fields.html, /name="social_url" type="url" required/);
  assert.doesNotMatch(fields.html, /add_shipping|shared-test-passcode/);
  for (const bad of [
    { social_platform: "" },
    { social_platform: "Unknown" },
    { social_handle: "" },
    { social_handle: "https://www.instagram.com/exampleclub/" },
    { social_platform: "Facebook", social_handle: "@exampleclub" },
    { social_url: undefined },
    { social_url: "https:///" },
    { social_url: "javascript:alert(1)" },
    { group_information: null },
    { group_information: { average_group_size: 0 } },
    { group_information: { average_group_size: 10.5 } },
    { group_information: { average_group_size: "20" } },
    { group_information: { average_group_size: 20, active_members: -1 } },
    { group_information: { average_group_size: 20, activities: "x".repeat(161) } },
    { shipping_address: null },
    { shipping_address: { ...contact.shipping_address, city: "  " } },
    { shipping_address: { ...contact.shipping_address, postal_code: "1" } },
    { ach_requested: null },
    { ach_requested: "true" },
  ]) {
    assert.equal((await request({ ...contact, ...bad })).code, 400);
  }
  assert.equal(queue.mock.callCount(), 0);
  assert.equal((await request(contact)).code, 204);
  assert.equal(queue.mock.callCount(), 1);
  const options = queue.mock.calls[0].arguments[1];
  assert.ok(!JSON.stringify(options).includes(passcode));
  const { payload } = JSON.parse(options.body);
  assert.equal(payload.social_platform, contact.social_platform);
  assert.equal(payload.social_url, contact.social_url);
  assert.equal(payload.ach_requested, false);
  assert.equal(payload.shipping_address.city, "Dallas");
  assert.equal(Object.hasOwn(payload, "group_information"), false);
  const legacyGroup = {
    average_group_size: 24,
    active_members: 50,
    activities: "Cycling",
    location: "Dallas",
    meetup_frequency: "Weekly",
  };
  assert.equal((await request({ ...contact, group_information: legacyGroup })).code, 204);
  const { payload: legacy } = JSON.parse(queue.mock.calls.at(-1).arguments[1].body);
  assert.deepEqual(legacy.group_information, legacyGroup);
  for (const [social_platform, social_handle, url] of [
    ["Instagram", "@exampleclub", "https://www.instagram.com/exampleclub/"],
    ["TikTok", "example.club", "https://www.tiktok.com/@example.club"],
  ]) {
    assert.equal((await request({ ...contact, social_platform, social_handle, social_url: undefined })).code, 204);
    const { payload: saved } = JSON.parse(queue.mock.calls.at(-1).arguments[1].body);
    assert.equal(saved.social_url, url);
  }
  for (const ach_requested of [false, true]) {
    assert.equal((await request({ ...contact, ach_requested })).code, 204);
    const deferred = JSON.parse(queue.mock.calls.at(-1).arguments[1].body);
    assert.equal(deferred.payload.ach_requested, ach_requested);
  }
});
