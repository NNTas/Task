import { useEffect, useRef, useState } from "react";
import Head from "next/head";
import ScheduleClock from "@/components/schedule-clock";
import { decodeStore, EMPTY_STORE, resolveSchedule, SCHEDULE_EVENTS, type ScheduleStore, type AccessContext } from "@/lib/day-schedule";
import { getTimerBridge } from "@/lib/timer-window";

const OPACITY_KEY="daystack.scheduleWindowOpacity.v1";
export default function DayScheduleWindow(){
  const [store,setStore]=useState<ScheduleStore>(EMPTY_STORE);
  const [connected,setConnected]=useState(false);
  const [access,setAccess]=useState<AccessContext>({events:[],known:false,now:0});
  const [realNow,setRealNow]=useState(0);
  const [virtualOffset,setVirtualOffset]=useState<number|undefined>(undefined);
  const [opacity,setOpacity]=useState(100);
  const [error,setError]=useState("");
  const requested=useRef(100);
  const applying=useRef(false);
  const last=useRef(0);
  const applyOpacity=async()=>{
    if(applying.current)return;
    const api=getTimerBridge();
    if(!api)return;
    applying.current=true;
    let value=requested.current;
    try{
      do{value=requested.current;await api.core.invoke("set_schedule_window_opacity",{percent:value});}while(value!==requested.current);
      localStorage.setItem(OPACITY_KEY,String(value));setError("");
    }catch{setError("ウィンドウの透明度を変更できませんでした。");requested.current=100;setOpacity(100);await api.core.invoke("set_schedule_window_opacity",{percent:100}).catch(()=>{});}
    finally{applying.current=false;}
  };
  const changeOpacity=(value:number)=>{requested.current=value;setOpacity(value);void applyOpacity();};
  useEffect(()=>{
    const api=getTimerBridge();
    if(!api){setError("DayStackの別窓専用画面です。");return;}
    try{const raw=localStorage.getItem(OPACITY_KEY);const v=raw===null?100:Number(raw);if(Number.isFinite(v)&&v>=20&&v<=100)changeOpacity(v);}catch{}
    let disposed=false,cleanup:(()=>void)|undefined,heartbeat:number|undefined;
    const hello=()=>{
      if(disposed)return;
      setRealNow(Date.now());
      if(Date.now()-last.current>7000)setConnected(false);
      void api.event.emitTo("main",SCHEDULE_EVENTS.ready).catch(()=>{});
    };
    void api.event.listen<unknown>(SCHEDULE_EVENTS.state,event=>{
      if(disposed)return;
      const payload=event.payload as {store?:unknown;access?:AccessContext;virtualOffset?:number};
      const next=decodeStore(payload?.store??event.payload);
      if(!next)return;
      if(payload?.access&&Array.isArray(payload.access.events))setAccess(payload.access);
      setVirtualOffset(typeof payload?.virtualOffset==="number"?payload.virtualOffset:undefined);
      setStore(next);last.current=Date.now();setRealNow(last.current);setConnected(true);
    }).then(fn=>{if(disposed){fn();return;}cleanup=fn;hello();heartbeat=window.setInterval(hello,2000);}).catch(()=>setError("メイン画面との接続に失敗しました。"));
    return()=>{disposed=true;cleanup?.();if(heartbeat!==undefined)window.clearInterval(heartbeat);};
  },[]);
  const now=(realNow||Date.now())+(virtualOffset??0);
  return <div className="ds-shell ds-schedule-window"><Head><title>DayStack — デイスケジュール</title></Head>
    <div className="ds-schedule-window-head"><strong>デイスケジュール</strong><label>透明度 <input type="range" min="20" max="100" value={opacity} onChange={e=>changeOpacity(Number(e.target.value))}/>{opacity}%</label></div>
    <ScheduleClock schedule={resolveSchedule(store,new Date(now).getDay(),{...access,now})} compact virtualNow={virtualOffset===undefined?undefined:now}/>
    <p role="status" className="ds-secondary-status">{error||(connected?"メイン画面と同期中":"メイン画面に接続中…")}</p>
  </div>;
}
