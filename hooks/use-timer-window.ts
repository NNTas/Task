import { useEffect, useRef, useState } from "react";
import { getTimerBridge, isTimerAction, TIMER_EVENTS, TIMER_LABEL, type TimerAction, type TimerSnapshot } from "@/lib/timer-window";

export function useTimerWindow(state: TimerSnapshot, onAction: (action: TimerAction) => void) {
  const [detached, setDetached] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef({ state, onAction });
  const opening = useRef(false);

  useEffect(() => { latest.current = { state, onAction }; }, [state, onAction]);

  useEffect(() => {
    const api = getTimerBridge();
    if (!api) return;
    let disposed = false;
    const cleanups: (() => void)[] = [];
    const addCleanup = (unlisten: () => void) => {
      if (disposed) unlisten();
      else cleanups.push(unlisten);
    };
    const publish = () => api.event.emitTo(TIMER_LABEL, TIMER_EVENTS.state, latest.current.state).catch(() => {});
    void api.event.listen(TIMER_EVENTS.ready, () => {
      if (disposed) return;
      setDetached(true);
      void publish();
    }).then(addCleanup).catch(() => { if (!disposed) setError("タイマーの別窓接続を初期化できませんでした。"); });
    void api.event.listen<unknown>(TIMER_EVENTS.action, event => {
      if (!disposed && isTimerAction(event.payload)) latest.current.onAction(event.payload);
    }).then(addCleanup).catch(() => { if (!disposed) setError("タイマーの別窓操作を初期化できませんでした。"); });
    void api.event.listen(TIMER_EVENTS.closed, () => {
      if (!disposed) setDetached(false);
    }).then(addCleanup).catch(() => {});
    // Also reconcile native window existence after hot reload, or if a close event was missed.
    const reconcile = () => {
      if (opening.current) return;
      void api.core.invoke<boolean>("is_timer_window_open").then(open => {
        if (!disposed && !opening.current) setDetached(open);
      }).catch(() => {});
    };
    reconcile();
    const interval = window.setInterval(reconcile, 2000);
    return () => { disposed = true; window.clearInterval(interval); cleanups.forEach(cleanup => cleanup()); };
  }, []);

  useEffect(() => {
    const api = getTimerBridge();
    if (api && detached) void api.event.emitTo(TIMER_LABEL, TIMER_EVENTS.state, state).catch(() => {});
  }, [detached, state.minutes, state.seconds, state.remaining, state.running, state.pomodoro, state.scheduled?.label, state.scheduled?.phase, state.idleGuard?.enabled, state.idleGuard?.minutes, state.idleGuard?.warning]);

  const open = async () => {
    if (opening.current) return;
    const api = getTimerBridge();
    if (!api) { setError("別窓機能はDayStackのWindowsアプリで利用できます。"); return; }
    opening.current = true;
    setBusy(true);
    setError("");
    try {
      await api.core.invoke("open_timer_window");
      setDetached(true);
      await api.event.emitTo(TIMER_LABEL, TIMER_EVENTS.state, latest.current.state).catch(() => {});
    } catch {
      setError("タイマーの別窓を開けませんでした。");
    } finally {
      opening.current = false;
      setBusy(false);
    }
  };

  const close = async () => {
    if (opening.current) return;
    const api = getTimerBridge();
    if (!api) return;
    opening.current = true;
    setBusy(true);
    setError("");
    try { await api.core.invoke("close_timer_window"); setDetached(false); }
    catch { setError("タイマーの別窓を閉じられませんでした。"); }
    finally { opening.current = false; setBusy(false); }
  };

  return { detached, busy, error, open, close };
}
