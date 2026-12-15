import { useEffect, useRef, useState } from "react";
import { decodeStore, EMPTY_STORE, SCHEDULE_KEY, SCHEDULE_EVENTS, SCHEDULE_LABEL, type ScheduleStore, type AccessContext } from "@/lib/day-schedule";
import { getTimerBridge } from "@/lib/timer-window";

export function useDaySchedules(access: AccessContext, virtualOffset?:number) {
  const [store, setStore] = useState<ScheduleStore>(EMPTY_STORE);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);
  const latest = useRef(EMPTY_STORE);
  const latestAccess = useRef(access);
  const latestOffset=useRef(virtualOffset);
  useEffect(()=>{latestAccess.current=access;latestOffset.current=virtualOffset;},[access,virtualOffset]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SCHEDULE_KEY);
      if (raw) {
        const decoded = decodeStore(JSON.parse(raw));
        if (!decoded) throw new Error("Invalid schedule");
        latest.current = decoded;
        setStore(decoded);
      }
      setReady(true);
    } catch { setError("保存済みスケジュールを読み込めませんでした。元データを上書きしないため保存を停止しています。"); }
  }, []);
  useEffect(() => {
    if (!ready) return;
    const api = getTimerBridge();
    if (!api) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void api.event.listen(SCHEDULE_EVENTS.ready, () => {
      if (!disposed) void api.event.emitTo(SCHEDULE_LABEL,SCHEDULE_EVENTS.state,{store:latest.current,access:latestAccess.current,virtualOffset:latestOffset.current}).catch(()=>{});
    }).then(fn=>{if(disposed)fn();else cleanup=fn;}).catch(()=>{});
    return ()=>{disposed=true;cleanup?.();};
  }, [ready]);
  const save = (next: ScheduleStore) => {
    if (!ready) return false;
    try {
      localStorage.setItem(SCHEDULE_KEY, JSON.stringify(next));
      latest.current = next;
      setStore(next);
      setError("");
      const api=getTimerBridge();
      if(api)void api.event.emitTo(SCHEDULE_LABEL,SCHEDULE_EVENTS.state,{store:next,access:latestAccess.current,virtualOffset:latestOffset.current}).catch(()=>{});
      return true;
    } catch {setError("スケジュールを保存できませんでした。空き容量などを確認してください。");return false;}
  };
  const open = async () => {
    const api=getTimerBridge();
    if(!api){setError("別窓表示はWindows版DayStackで利用できます。");return;}
    if(opening)return;
    setOpening(true);
    try{
      await api.core.invoke("open_schedule_window");
      await api.event.emitTo(SCHEDULE_LABEL,SCHEDULE_EVENTS.state,{store:latest.current,access:latestAccess.current,virtualOffset:latestOffset.current}).catch(()=>{});
    }catch{setError("スケジュールの別窓を開けませんでした。");}
    finally{setOpening(false);}
  };
  return {store,ready,error,save,open,opening};
}
