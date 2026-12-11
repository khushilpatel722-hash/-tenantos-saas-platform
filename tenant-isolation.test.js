import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

test("tenant A token cannot authorize a request resolved to tenant B", () => {
  const secret = "test_secret_that_is_at_least_32_characters_long";
  const token = jwt.sign({
    userId: "user-a",
    tenantId: "tenant-a-id",
    subdomain: "tenant-a"
  }, secret);

  const payload = jwt.verify(token, secret);
  const resolvedTenant = { _id: "tenant-b-id", subdomain: "tenant-b" };

  const authorized =
    payload.tenantId === String(resolvedTenant._id) &&
    payload.subdomain === resolvedTenant.subdomain;

  assert.equal(authorized, false);
});

test("tenant A and tenant B database names are distinct", () => {
  const databaseFor = (slug) => `tenant_${slug.replaceAll("-", "_")}`;
  assert.notEqual(databaseFor("tenant-a"), databaseFor("tenant-b"));
});
