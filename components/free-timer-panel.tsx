import { Timer, ExternalLink, PanelTopClose } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { formatTime } from "@/lib/todo-utils";
import type { TimerSnapshot, TimerAction } from "@/lib/timer-window";

type Props = {
  state: TimerSnapshot;
  onAction: (action: TimerAction) => void;
  onMove: () => void;
  detached?: boolean;
  busy?: boolean;
  disabled?: boolean;
};

export default function FreeTimerPanel({ state, onAction, onMove, detached = false, busy = false, disabled = false }: Props) {
  return (
    <Card className="ds-free-timer">
      <div className="ds-timer-toolbar">
        <h2 className="ds-timer-title"><Timer size={20} /> フリータイマー</h2>
        <Button variant="outline" size="sm" className="ds-window-button" onClick={onMove} disabled={busy}>
          {detached ? <PanelTopClose size={15} /> : <ExternalLink size={15} />}
          {detached ? "元に戻す" : "別窓に移動"}
        </Button>
      </div>
      <div className="ds-timer-digits">{formatTime(state.remaining)}</div>
      <p className="text-sm text-center opacity-85">{state.scheduled ? state.scheduled.label+" · "+state.scheduled.phase : state.pomodoro ? "🍅 ポモドーロモード" : "通常タイマー"}</p>
      {state.scheduled ? <div className="flex justify-center"><Button variant="outline" className="ds-window-button" onClick={()=>onAction({kind:"reset"})} disabled={disabled}>自動タイマーを停止</Button></div> : <>
      <div className="flex justify-center items-center gap-3 flex-wrap">
        <Input aria-label="分" value={state.minutes} onChange={e => onAction({ kind: "minutes", value: e.target.value })} type="number" placeholder="分" className="w-24 text-center text-black" disabled={disabled || state.pomodoro || state.running} />
        <span className="text-2xl">:</span>
        <Input aria-label="秒" value={state.seconds} onChange={e => onAction({ kind: "seconds", value: e.target.value })} type="number" placeholder="秒" className="w-24 text-center text-black" min="0" max="59" disabled={disabled || state.pomodoro || state.running} />
      </div>
      <div className="flex justify-center gap-2 flex-wrap">
        {!state.running && <Button onClick={() => onAction({ kind: "start" })} size="lg" disabled={disabled}>スタート</Button>}
        <Button onClick={() => onAction({ kind: "toggle" })} size="lg" variant="secondary" disabled={disabled}>{state.running ? "ポーズ" : "再開"}</Button>
        <Button onClick={() => onAction({ kind: "reset" })} size="lg" variant="outline" className="ds-window-button" disabled={disabled}>リセット</Button>
        {!state.running && <Button onClick={() => onAction({ kind: "mode" })} size="lg" variant="outline" className="ds-window-button" disabled={disabled}>{state.pomodoro ? "通常モード" : "ポモドーロ"}</Button>}
      </div>
      </>}
      {state.idleGuard&&<div className="ds-idle-settings">
        <label><input type="checkbox" checked={state.idleGuard.enabled} disabled={disabled} onChange={e=>onAction({kind:"idle-enabled",value:e.target.checked})}/> 起きろゴラァ！</label>
        <label>無操作 <select value={state.idleGuard.minutes} disabled={disabled||!state.idleGuard.enabled} onChange={e=>onAction({kind:"idle-minutes",value:Number(e.target.value)})}>{Array.from({length:60},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}分</option>)}</select></label>
        {state.idleGuard.warning&&<strong role="alert">起きろゴラァ！</strong>}
      </div>}
    </Card>
  );
}
