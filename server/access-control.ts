import { createHash, randomBytes, timingSafeEqual } from "crypto";

export type Role = "DM" | "PC";

export type AccessControl = {
  /** Resolve the role for a password or an access token issued by `getAccessToken`. */
  getRole: (credential: unknown) => Role | null;
  /**
   * Token that can be embedded into (image) URLs instead of the actual password.
   * Tokens are only valid until the server is restarted.
   */
  getAccessToken: (role: Role) => string;
};

const hash = (input: string) => createHash("sha256").update(input).digest();

const isEqual = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));

export const createAccessControl = (config: {
  dmPassword: string | null;
  pcPassword: string | null;
}): AccessControl => {
  const accessTokens: Record<Role, string> = {
    DM: randomBytes(32).toString("hex"),
    PC: randomBytes(32).toString("hex"),
  };

  // If only a player password is configured, that password also protects the DM area.
  // Otherwise everyone could get DM access without any password.
  const dmPassword = config.dmPassword || config.pcPassword;
  const pcPassword = config.pcPassword;

  return {
    getRole: (credential) => {
      const value = typeof credential === "string" ? credential : "";

      if (isEqual(value, accessTokens.DM)) {
        return "DM";
      }
      if (isEqual(value, accessTokens.PC)) {
        return "PC";
      }
      if (!dmPassword || isEqual(value, dmPassword)) {
        return "DM";
      }
      if (!pcPassword || isEqual(value, pcPassword)) {
        return "PC";
      }
      return null;
    },
    getAccessToken: (role) => accessTokens[role],
  };
};

/**
 * Remove credentials from a URL, so it can be logged.
 */
export const redactCredentials = (url: string) =>
  url.replace(/([?&](?:authorization|password)=)[^&#]*/gi, "$1[redacted]");
