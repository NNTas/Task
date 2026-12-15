import { useEffect, useRef, useState } from "react";
import { currentOccurrence, timerAt, type Occurrence, type ScheduledTimer } from "@/lib/schedule-automation";
import { resolveSchedule, type AccessContext, type ScheduleStore } from "@/lib/day-schedule";
import { getTimerBridge } from "@/lib/timer-window";

const LEDGER="daystack.automationLedger.v1";
const RUNNING="daystack.scheduledTimer.v1";
type Warning = { key:string; title:string; deadline:number; end:number; grace:number; visible:boolean };
type Options={store:ScheduleStore;ready:boolean;access:AccessContext;manualRunning:boolean;cheatActive:boolean;cheatReady:boolean;beep:()=>void};

export function useScheduleAutomation(options:Options){
  const [timer,setTimer]=useState<ScheduledTimer|null>(null);
  const [warning,setWarning]=useState<Warning|null>(null);
  const [seconds,setSeconds]=useState(0);
  const [status,setStatus]=useState("");
  const latest=useRef(options);
  const active=useRef<Occurrence|null>(null);
  const pending=useRef<Warning|null>(null);
  const handled=useRef<Record<string,number>>({});
  const phase=useRef("");
  const previousTick=useRef(0);
  const lastAlarm=useRef<Occurrence|null>(null);
  useEffect(()=>{latest.current=options;});
  const notify=()=>{
    const api=getTimerBridge();
    if(api)void api.core.invoke("daystack_alarm").catch(()=>latest.current.beep());
    else latest.current.beep();
  };
  const remember=(key:string,now:number)=>{
    handled.current[key]=now;
    try{localStorage.setItem(LEDGER,JSON.stringify(handled.current));}catch{}
  };
  const clearTimer=()=>{
    active.current=null;phase.current="";setTimer(null);
    try{localStorage.removeItem(RUNNING);}catch{}
  };
  const stopTimer=()=>{clearTimer();setStatus("スケジュールタイマーを停止しました。");};
  const cancelSleep=()=>{
    if(pending.current)remember(pending.current.key,Date.now());
    pending.current=null;setWarning(null);setSeconds(0);setStatus("今回のスリープをキャンセルしました。");
  };
  useEffect(()=>{
    if(!options.ready)return;
    try{
      const data=JSON.parse(localStorage.getItem(LEDGER)||"{}");
      if(data&&typeof data==="object")for(const key of Object.keys(data)){
        if(typeof data[key]==="number"&&Date.now()-data[key]<3*86400000)handled.current[key]=data[key];
      }
      const saved=JSON.parse(localStorage.getItem(RUNNING)||"null");
      if(saved&&typeof saved.key==="string"&&typeof saved.end==="number"&&saved.end>Date.now())active.current=saved;
    }catch{}
    const tick=()=>{
      const o=latest.current,now=Date.now(),gap=previousTick.current?now-previousTick.current:0;
      previousTick.current=now;
      const enabled=o.ready&&o.cheatReady&&o.store.automationEnabled!==false;
      if(enabled&&!o.store.manualId&&o.access.now===0&&o.store.schedules.some(s=>s.access))return;
      const schedule=(enabled||o.cheatActive)&&o.ready?resolveSchedule(o.store,new Date(now).getDay(),{...o.access,now}):null;
      const candidate=currentOccurrence(schedule,now);
      const occurrence=o.cheatActive&&candidate?.action.kind!=="sleep"?null:candidate;
      const currentKey=occurrence?.key;
      if(lastAlarm.current&&lastAlarm.current.key!==currentKey){
        if(enabled&&!o.cheatActive&&now>=lastAlarm.current.end&&now-lastAlarm.current.end<15000){notify();setStatus(lastAlarm.current.title+"：終了時刻です。");}
        lastAlarm.current=null;
      }
      if(pending.current){
        const p=pending.current;
        // Never execute a missed countdown after suspension, a clock jump, or a schedule change.
        if(!enabled||!o.store.sleepEnabled||currentKey!==p.key||occurrence?.action.kind!=="sleep"||occurrence.action.grace!==p.grace||now>=p.end||gap>15000||gap<0){
          cancelSleep();
        }else if(!p.visible){
          // The native warning window has not been shown yet: never sleep.
          if(now>=p.deadline)cancelSleep();
        }else if(now>=p.deadline){
          pending.current=null;setWarning(null);setSeconds(0);
          remember(p.key,now);
          const api=getTimerBridge();
          if(api){setStatus("PCをスリープします。");void api.core.invoke("daystack_sleep").catch(e=>setStatus("スリープに失敗しました: "+String(e)));}
          else setStatus("スリープはWindows版で利用できます。");
        }else setSeconds(Math.ceil((p.deadline-now)/1000));
      }
      if(active.current){
        const a=active.current;
        if(!enabled||o.cheatActive||currentKey!==a.key||JSON.stringify(occurrence?.action)!==JSON.stringify(a.action)||now>=a.end){
          if(enabled&&!o.cheatActive&&now>=a.end&&now-a.end<15000){notify();setStatus("スケジュールタイマーが終了しました。");}
          clearTimer();
        }else{
          const value=timerAt(a,now);
          if(value){
            if(phase.current&&phase.current!==value.phase&&gap<15000)notify();
            phase.current=value.phase;setTimer(value);
          }else clearTimer();
        }
      }
      if(!occurrence||(!enabled&&!(o.cheatActive&&occurrence.action.kind==="sleep")))return;
      if(handled.current[occurrence.key]){
        if(occurrence.action.kind==="alarm"&&!lastAlarm.current)lastAlarm.current=occurrence;
        return;
      }
      const action=occurrence.action;
      if(action.kind==="sleep"){
        if(!getTimerBridge()||now-occurrence.start>=60000)return;
        if(!enabled||!o.store.sleepEnabled){
          if(o.cheatActive){
            remember(occurrence.key,now);notify();
            setStatus("睡眠時間になりました。おやすみなさい。（強制睡眠はOFF）");
            void getTimerBridge()?.core.invoke("show_sleep_warning").catch(()=>{});
          }
          return;
        }
        // A full visible grace period is always provided. Don't replay a missed bedtime.
        remember(occurrence.key,now);
        const p:Warning={key:occurrence.key,title:occurrence.title,deadline:now+action.grace*60000,end:occurrence.end,grace:action.grace,visible:false};
        if(p.deadline>=p.end){setStatus("睡眠時間が猶予時間より短いためスリープを見送りました。");return;}
        pending.current=p;setWarning(p);setSeconds(action.grace*60);notify();
        void getTimerBridge()?.core.invoke("show_sleep_warning").then(()=>{
          if(pending.current?.key!==p.key)return;
          const deadline=Date.now()+p.grace*60000;
          if(deadline>=p.end){cancelSleep();return;}
          pending.current={...p,deadline,visible:true};setWarning(pending.current);
        }).catch(()=>{
          if(pending.current?.key===p.key){cancelSleep();setStatus("睡眠警告を表示できなかったため、スリープを中止しました。");}
        });
      }else if(action.kind==="alarm"){
        remember(occurrence.key,now);
        lastAlarm.current=occurrence;
        if(now-occurrence.start<60000){notify();setStatus(occurrence.title+"：開始時刻です。");}
      }else if(action.kind==="timer"||action.kind==="pomodoro"){
        remember(occurrence.key,now);
        if(o.manualRunning){setStatus("手動タイマーが作動中のため「"+occurrence.title+"」の自動タイマーを見送りました。");return;}
        active.current=occurrence;
        try{localStorage.setItem(RUNNING,JSON.stringify(occurrence));}catch{}
        const value=timerAt(occurrence,now);
        if(value){phase.current=value.phase;setTimer(value);notify();setStatus("スケジュールタイマー: "+occurrence.title);}
      }
    };
    tick();
    const id=window.setInterval(tick,1000);
    let disposed=false, unlisten:(()=>void)|undefined;
    const api=getTimerBridge();
    if(api)void api.event.listen("daystack-cheat-returned",()=>{if(!disposed)tick();}).then(fn=>{if(disposed)fn();else unlisten=fn;}).catch(()=>{});
    window.addEventListener("focus",tick);
    document.addEventListener("visibilitychange",tick);
    return()=>{disposed=true;unlisten?.();window.clearInterval(id);window.removeEventListener("focus",tick);document.removeEventListener("visibilitychange",tick);};
  },[options.ready]);
  return {timer,warning,seconds,status,stopTimer,cancelSleep};
}
