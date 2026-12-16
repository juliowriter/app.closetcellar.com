/** A required secret from the environment. Fails loudly instead of falling back to a guessable default. */
export function requireSecret(name: "LINK_SECRET" | "SESSION_SECRET"): string {
  const v = process.env[name];
  if (!v || v.length < 32) throw new Error(`${name} must be set (32+ characters) in .env`);
  return v;
}
