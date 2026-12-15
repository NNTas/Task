import { useEffect, useState } from "react";
import { localDay, type AccessContext, type AccessEvent } from "@/lib/day-schedule";
import { getTimerBridge } from "@/lib/timer-window";

const KEY="daystack.accessEvents.v1";
export function useWindowsAccess(){
  const [context,setContext]=useState<AccessContext>({events:[],known:false,now:0});
  const [status,setStatus]=useState("Windowsログイン情報を確認中");
  useEffect(()=>{
    let disposed=false,busy=false,previousLocked:boolean|undefined;
    let events:AccessEvent[]=[];
    try{
      const data=JSON.parse(localStorage.getItem(KEY)||"[]");
      if(Array.isArray(data))events=data.filter(x=>x&&Number.isFinite(x.at)&&(x.kind==="login"||x.kind==="unlock"));
    }catch{}
    const api=getTimerBridge();
    const poll=async()=>{
      if(disposed||busy)return;
      busy=true;
      try{
        const now=Date.now();
        if(!api)throw Error("Windows版のみ");
        const session=await api.core.invoke<{loginMs:number;locked:boolean|null}>("get_daystack_session");
        if(disposed)return;
        if(!Number.isFinite(session.loginMs)||session.loginMs<=0||session.loginMs>now+1000)throw Error("invalid logon");
        events=events.filter(e=>localDay(e.at)===localDay(now));
        if(localDay(session.loginMs)===localDay(now)&&!events.some(e=>e.kind==="login"&&e.at===session.loginMs))
          events.push({kind:"login",at:session.loginMs});
        if(previousLocked===true&&session.locked===false)events.push({kind:"unlock",at:Date.now()});
        previousLocked=session.locked===null?undefined:session.locked;
        localStorage.setItem(KEY,JSON.stringify(events));
        setContext({events:[...events],known:true,now:Date.now()});
        setStatus("Windowsログイン: "+new Date(session.loginMs).toLocaleString("ja-JP"));
      }catch{if(!disposed){setContext({events:[...events],known:false,now:Date.now()});setStatus("ログイン情報を取得できません。曜日・手動選択を使用します。");}}
      finally{busy=false;}
    };
    void poll();
    const id=window.setInterval(()=>void poll(),3000);
    return()=>{disposed=true;window.clearInterval(id);};
  },[]);
  return {context,status};
}
