import { useEffect, useRef, useState } from "react";
import { CHEAT_LIMIT, EMPTY_CHEAT, cheatStatus, consumeCheat, decodeCheat, cheatWakeAt, type CheatLedger } from "@/lib/cheat-day";
import { type AccessContext, type ScheduleStore } from "@/lib/day-schedule";
import { getTimerBridge } from "@/lib/timer-window";

const KEY = "daystack.cheatDays.v1";
export function useCheatDay(){
  const [ledger,setLedger] = useState<CheatLedger>(EMPTY_CHEAT);
  const [now,setNow] = useState(0);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const latest=useRef(EMPTY_CHEAT);
  const inFlight=useRef(false);
  useEffect(()=>{
    try{
      const raw=localStorage.getItem(KEY);
      const decoded=raw?decodeCheat(JSON.parse(raw)):EMPTY_CHEAT;
      if(!decoded)throw Error("invalid cheat ledger");
      latest.current=decoded;setLedger(decoded);setReady(true);
    }catch{setError("チートデイの使用履歴を読み込めません。履歴を保護するため利用を停止しました。");}
    const refresh=()=>setNow(Date.now());
    refresh();
    const id=window.setInterval(refresh,1000);
    window.addEventListener("focus",refresh);
    return()=>{window.clearInterval(id);window.removeEventListener("focus",refresh);};
  },[]);
  const status=now?cheatStatus(ledger,now):{today:"",active:false,remaining:CHEAT_LIMIT};
  const hide=async(store:ScheduleStore, access:AccessContext, onActivate:()=>void)=>{
    if(!ready||inFlight.current)return;
    const api=getTimerBridge();
    if(!api){setError("チートデイはWindows版で利用できます。");return;}
    const time=Date.now();
    const current=cheatStatus(latest.current,time);
    const next=consumeCheat(latest.current,time);
    if(!next){setError("今月のチートデイは使い切りました。");return;}
    if(!current.active&&!window.confirm("チートデイを1回使用しますか？ 今日のスケジュールと監視を休止します。睡眠時間には再表示されます。今月の残りは "+(current.remaining-1)+" 回です。"))return;
    const wake=cheatWakeAt(store,access,time);
    // Do not hide immediately before the bedtime notification.
    if(wake-time<5000){setError("まもなく睡眠時間または日付変更です。");return;}
    inFlight.current=true;setBusy(true);setError("");
    const previous=latest.current;
    try{
      localStorage.setItem(KEY,JSON.stringify(next));
      latest.current=next;setLedger(next);
      onActivate();
      await api.core.invoke("enter_cheat_background",{wakeAt:wake});
    }catch(e){
      try{localStorage.setItem(KEY,JSON.stringify(previous));latest.current=previous;setLedger(previous);}catch{}
      setError("チートデイを開始できませんでした: "+String(e));
    }finally{inFlight.current=false;setBusy(false);}
  };
  return {...status,ready,busy,error,hide};
}
