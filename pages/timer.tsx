import { useEffect, useRef, useState } from "react";
import Head from "next/head";
import FreeTimerPanel from "@/components/free-timer-panel";
import { getTimerBridge, isTimerSnapshot, TIMER_EVENTS, type TimerSnapshot, type TimerAction } from "@/lib/timer-window";

const initial: TimerSnapshot = { minutes: "25", seconds: "00", remaining: 25 * 60, running: false, pomodoro: true };

export default function TimerWindow() {
  const [state, setState] = useState(initial);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lastMessage = useRef(0);

  useEffect(() => {
    const api = getTimerBridge();
    if (!api) { setError("この画面はDayStackの別ウィンドウ用です。"); return; }
    let disposed = false;
    let cleanup: (() => void) | undefined;
    let heartbeat: number | undefined;
    const hello = () => {
      if (disposed) return;
      if (Date.now() - lastMessage.current > 6000) setConnected(false);
      void api.event.emitTo("main", TIMER_EVENTS.ready).catch(() => {});
    };
    void api.event.listen<unknown>(TIMER_EVENTS.state, event => {
      if (disposed || !isTimerSnapshot(event.payload)) return;
      lastMessage.current = Date.now();
      setState(event.payload);
      setConnected(true);
      setError("");
    }).then(unlisten => {
      if (disposed) { unlisten(); return; }
      cleanup = unlisten;
      hello();
      heartbeat = window.setInterval(hello, 1500);
    }).catch(() => { if (!disposed) setError("メイン画面との接続に失敗しました。"); });
    return () => { disposed = true; cleanup?.(); if (heartbeat !== undefined) window.clearInterval(heartbeat); };
  }, []);

  const send = (action: TimerAction) => {
    if (!connected) return;
    const api = getTimerBridge();
    if (!api) return;
    if (action.kind === "minutes" || action.kind === "seconds")
      setState(prev => ({ ...prev, [action.kind]: action.value }));
    void api.event.emitTo("main", TIMER_EVENTS.action, action).catch(() => {
      setError("操作を送信できませんでした。");
      setConnected(false);
    });
  };
  const dock = async () => {
    const api = getTimerBridge();
    if (!api || busy) return;
    setBusy(true);
    try { await api.core.invoke("close_timer_window"); }
    catch { setError("別窓を閉じられませんでした。"); setBusy(false); }
  };

  return (
    <div className="ds-shell ds-secondary-window">
      <Head><title>DayStack — フリータイマー</title></Head>
      <FreeTimerPanel state={state} onAction={send} onMove={() => void dock()} detached busy={busy} disabled={!connected} />
      <p className="ds-secondary-status" role="status">{error || (connected ? "メイン画面と同期中" : "メイン画面に接続中…")}</p>
    </div>
  );
}
