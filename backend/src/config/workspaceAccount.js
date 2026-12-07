export function getWorkspaceAccount() {
  const email = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
  const username = (process.env.OWNER_USERNAME || '').trim().toLowerCase();
  return email && username ? { email, username } : null;
}
