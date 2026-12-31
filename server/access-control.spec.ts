import { createAccessControl, redactCredentials } from "./access-control";

const dm = "dm-password";
const pc = "pc-password";

test("resolves the role for the passwords", () => {
  const { getRole } = createAccessControl({ dmPassword: dm, pcPassword: pc });
  expect(getRole(dm)).toEqual("DM");
  expect(getRole(pc)).toEqual("PC");
  expect(getRole("nope")).toEqual(null);
  expect(getRole(undefined)).toEqual(null);
  expect(getRole([dm])).toEqual(null);
});

test("does not require a password if none is configured", () => {
  const { getRole } = createAccessControl({ dmPassword: "", pcPassword: null });
  expect(getRole(undefined)).toEqual("DM");
});

test("does not require a player password if only the dm password is configured", () => {
  const { getRole } = createAccessControl({ dmPassword: dm, pcPassword: null });
  expect(getRole(undefined)).toEqual("PC");
  expect(getRole(dm)).toEqual("DM");
});

test("does not grant anonymous access if only the player password is configured", () => {
  const { getRole } = createAccessControl({ dmPassword: null, pcPassword: pc });
  expect(getRole(undefined)).toEqual(null);
  expect(getRole("nope")).toEqual(null);
  expect(getRole(pc)).toEqual("DM");
});

test("resolves the role for the access tokens", () => {
  const a = createAccessControl({ dmPassword: dm, pcPassword: pc });
  const b = createAccessControl({ dmPassword: dm, pcPassword: pc });
  expect(a.getRole(a.getAccessToken("DM"))).toEqual("DM");
  expect(a.getRole(a.getAccessToken("PC"))).toEqual("PC");
  expect(b.getRole(a.getAccessToken("DM"))).toEqual(null);
});

test("redacts credentials in urls", () => {
  expect(redactCredentials("/a?authorization=foo&b=1")).toEqual(
    "/a?authorization=[redacted]&b=1"
  );
  expect(redactCredentials("/?map_only&password=foo%20bar")).toEqual(
    "/?map_only&password=[redacted]"
  );
});
