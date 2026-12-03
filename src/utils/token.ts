const tokenKey = "l3-token";
const stores = () => ({
  persistent: localStorage,
  session: sessionStorage
});
export function getToken(): string | undefined {
  const { persistent, session } = stores();
  return session.getItem(tokenKey) ?? persistent.getItem(tokenKey) ?? undefined;
}
export function setToken(token: string, remember = false): void {
  clearToken();
  stores()[remember ? "persistent" : "session"].setItem(tokenKey, token);
}
export function clearToken(): void {
  const { persistent, session } = stores();
  persistent.removeItem(tokenKey);
  session.removeItem(tokenKey);
}
