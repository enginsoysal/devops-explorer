function commitIdentity(value) {
  if (!value || typeof value.id !== 'string' || !value.id.trim() || typeof value.name !== 'string' || !value.name.trim() || /[\x00-\x1f\x7f<>]/.test(value.name) || typeof value.email !== 'string' || !/^[^\s<>@\x00-\x1f\x7f]+@[^\s<>@\x00-\x1f\x7f]+$/.test(value.email)) {
    throw new Error('Azure DevOps did not provide a usable name and email for commit attribution. Reconnect with your personal work account; the app will not guess an identity.');
  }
  return { id: value.id.trim(), name: value.name.trim(), email: value.email };
}
function identityFromConnection(data) {
  const user = data?.authenticatedUser;
  if (!user || user.isContainer) throw new Error('Azure DevOps did not return an authenticated user. Reconnect.');
  const property = key => { const p = user.properties?.[key]; return typeof p === 'string' ? p : p?.$value; };
  const candidates = [property('Mail'), property('Email'), property('Account')];
  const email = candidates.find(value => typeof value === 'string' && /^[^\s<>@\x00-\x1f\x7f]+@[^\s<>@\x00-\x1f\x7f]+$/.test(value));
  return commitIdentity({ id: user.id, name: user.providerDisplayName || user.customDisplayName, email });
}
function sameIdentity(a, b) {
  return Boolean(a && b && a.id.toLowerCase() === b.id.toLowerCase() && a.name === b.name && a.email.toLowerCase() === b.email.toLowerCase());
}
module.exports = { commitIdentity, identityFromConnection, sameIdentity };
