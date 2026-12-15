// Named secondary-window communication. The main page remains the timer authority.
export type TimerSnapshot = {
  minutes: string;
  seconds: string;
  remaining: number;
  running: boolean;
  pomodoro: boolean;
  scheduled?: {label:string;phase:string};
  idleGuard?: {enabled:boolean;minutes:number;warning:boolean};
};
export type TimerAction =
  | { kind: "minutes" | "seconds"; value: string }
  | { kind: "start" | "toggle" | "reset" | "mode" }
  | { kind: "idle-enabled"; value: boolean }
  | { kind: "idle-minutes"; value: number };

export const TIMER_EVENTS = {
  ready: "daystack-timer-ready",
  state: "daystack-timer-state",
  action: "daystack-timer-action",
  closed: "daystack-timer-closed",
} as const;
export const TIMER_LABEL = "free-timer";

type TauriBridge = {
  core: { invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T> };
  event: {
    listen: <T>(event: string, handler: (event: { payload: T }) => void) => Promise<() => void>;
    emitTo: (label: string, event: string, payload?: unknown) => Promise<void>;
  };
};

export function getTimerBridge(): TauriBridge | undefined {
  if (typeof window === "undefined") return undefined;
  const api = (window as Window & { __TAURI__?: TauriBridge }).__TAURI__;
  return api?.core?.invoke && api?.event?.listen && api?.event?.emitTo ? api : undefined;
}

export function isTimerAction(value: unknown): value is TimerAction {
  if (!value || typeof value !== "object") return false;
  const action = value as { kind?: unknown; value?: unknown };
  if (action.kind === "minutes" || action.kind === "seconds")
    return typeof action.value === "string" && action.value.length <= 20;
  if(action.kind==="idle-enabled")return typeof action.value==="boolean";
  if(action.kind==="idle-minutes")return typeof action.value==="number"&&Number.isInteger(action.value)&&action.value>=1&&action.value<=60;
  return action.kind === "start" || action.kind === "toggle" || action.kind === "reset" || action.kind === "mode";
}

export function isTimerSnapshot(value: unknown): value is TimerSnapshot {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<TimerSnapshot>;
  return typeof state.minutes === "string" && typeof state.seconds === "string" &&
    typeof state.remaining === "number" && Number.isFinite(state.remaining) &&
    typeof state.running === "boolean" && typeof state.pomodoro === "boolean";
}
