import mitt from "mitt";
export interface AuthExpiredPayload {
  reason: "http_401";
  url: string;
}
type Events = {
  "auth-expired": AuthExpiredPayload;
};
const emitter = mitt<Events>();
let armed = true;
export function notifyAuthExpired(payload: AuthExpiredPayload): boolean {
  if (!armed) return false;
  armed = false;
  emitter.emit("auth-expired", payload);
  return true;
}
export function rearmAuthExpired(): void {
  armed = true;
}
export function onAuthExpired(handler: (payload: AuthExpiredPayload) => void) {
  emitter.on("auth-expired", handler);
  return () => emitter.off("auth-expired", handler);
}
export function __resetAuthExpiredGate(): void {
  armed = true;
  emitter.all.clear();
}
