export function getWorkspaceAccount(env = process.env) {
  const email = (env.OWNER_EMAIL || '').trim().toLowerCase();
  const username = (env.OWNER_USERNAME || '').trim().toLowerCase();
  return email && username ? { email, username } : null;
}
