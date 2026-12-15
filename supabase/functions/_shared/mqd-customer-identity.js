// Use fields from the server-verified Auth user, never from request payloads.
export function isOrderAccount(user) {
  if (!user?.id || user.is_anonymous) return false;
  const { provider, providers } = user.app_metadata || {};
  const hasProvider = name => provider === name || (Array.isArray(providers) && providers.includes(name));
  return hasProvider('google') || Boolean(hasProvider('email') && user.email && user.email_confirmed_at);
}
