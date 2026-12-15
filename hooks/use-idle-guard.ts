import { useEffect, useRef, useState } from "react";
import { getTimerBridge } from "@/lib/timer-window";
import { idleWarningDue } from "@/lib/cheat-day";

const KEY="daystack.idleGuard.v1";
export function useIdleGuard(running:boolean, paused:boolean, beep:()=>void){
  const [enabled,setEnabled]=useState(false);
  const [minutes,setMinutes]=useState(5);
  const [ready,setReady]=useState(false);
  const [warning,setWarning]=useState(false);
  const [error,setError]=useState("");
  const [idleSeconds,setIdleSeconds]=useState(0);
  const lastWarning=useRef(0);
  const runningSince=useRef(0);
  const latestBeep=useRef(beep);
  useEffect(()=>{latestBeep.current=beep;});
  useEffect(()=>{
    try{
      const raw=JSON.parse(localStorage.getItem(KEY)||"null");
      if(raw&&typeof raw.enabled==="boolean")setEnabled(raw.enabled);
      if(raw&&Number.isInteger(raw.minutes)&&raw.minutes>=1&&raw.minutes<=60)setMinutes(raw.minutes);
    }catch{}
    setReady(true);
  },[]);
  useEffect(()=>{
    if(ready)try{localStorage.setItem(KEY,JSON.stringify({enabled,minutes}));}catch{}
  },[ready,enabled,minutes]);
  useEffect(()=>{
    if(!ready||!enabled||!running||paused){
      setWarning(false);setIdleSeconds(0);lastWarning.current=0;runningSince.current=0;return;
    }
    runningSince.current=Date.now();
    const api=getTimerBridge();
    if(!api){setError("無操作検知はWindows版で利用できます。");return;}
    let disposed=false,busy=false;
    const check=async()=>{
      if(disposed||busy)return;
      busy=true;
      try{
        const idle=await api.core.invoke<number>("daystack_idle_ms");
        if(disposed)return;
        setError("");setIdleSeconds(Math.floor(idle/1000));
        if(idle<minutes*60000){
          lastWarning.current=0;setWarning(false);return;
        }
        const now=Date.now();
        if(idleWarningDue(idle,runningSince.current,now,minutes,lastWarning.current)){
          lastWarning.current=now;setWarning(true);
          void api.core.invoke("daystack_alarm").catch(()=>latestBeep.current());
          void api.core.invoke("show_sleep_warning").catch(()=>{});
        }
      }catch(e){if(!disposed){setError("無操作時間を取得できません: "+String(e));setWarning(false);}}
      finally{busy=false;}
    };
    void check();
    const id=window.setInterval(()=>void check(),2000);
    return()=>{disposed=true;window.clearInterval(id);};
  },[ready,enabled,running,paused,minutes]);
  return {enabled,minutes,ready,warning,error,idleSeconds,setEnabled,setMinutes:(value:number)=>{if(Number.isInteger(value)&&value>=1&&value<=60)setMinutes(value);},dismiss:()=>setWarning(false)};
}
