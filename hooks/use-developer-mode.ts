import { useEffect, useState } from "react";
import { getTimerBridge } from "@/lib/timer-window";

export function localDateTime(ms:number){
  const d=new Date(ms);
  const pad=(n:number)=>String(n).padStart(2,"0");
  return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes())+":"+pad(d.getSeconds());
}

export function useDeveloperMode(){
  const [available,setAvailable]=useState(false);
  const [enabled,setEnabled]=useState(false);
  const [busy,setBusy]=useState(false);
  const [offset,setOffset]=useState(0);
  const [realNow,setRealNow]=useState(0);
  const [revision,setRevision]=useState(0);
  const [sleepBypass,setSleepBypass]=useState(false);
  const [cheatOverride,setCheatOverride]=useState<boolean|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    let disposed=false;
    const api=getTimerBridge();
    if(api)void api.core.invoke<boolean>("daystack_developer_available").then(async v=>{
      // A WebView reload must not leave native sleep suppression enabled invisibly.
      if(v===true)await api.core.invoke("set_daystack_developer_mode",{enabled:false});
      if(!disposed)setAvailable(v===true);
    }).catch(e=>{if(!disposed)setError("開発者モード初期化に失敗: "+String(e));});
    const tick=()=>setRealNow(Date.now());
    tick();const id=window.setInterval(tick,1000);
    return()=>{disposed=true;window.clearInterval(id);};
  },[]);
  const toggle=async()=>{
    if(!available||busy)return;
    const api=getTimerBridge();if(!api)return;
    setBusy(true);setError("");
    try{
      await api.core.invoke("set_daystack_developer_mode",{enabled:!enabled});
      setOffset(0);setRealNow(Date.now());setRevision(v=>v+1);
      setSleepBypass(false);setCheatOverride(null);setEnabled(!enabled);
    }catch(e){setError("開発者モードの切替に失敗: "+String(e));}
    finally{setBusy(false);}
  };
  const jump=(ms:number)=>{
    if(!enabled||!Number.isFinite(ms))return;
    const real=Date.now();
    if(ms<real+offset-1000)setRevision(v=>v+1);
    setOffset(ms-real);setRealNow(real);
  };
  const advance=(minutes:number)=>jump(Date.now()+offset+minutes*60000);
  return {available,enabled,busy,offset,now:realNow?realNow+(enabled?offset:0):0,revision,sleepBypass,cheatOverride,error,toggle,jump,advance,
    reset:()=>{if(enabled){setOffset(0);setRealNow(Date.now());setRevision(v=>v+1);}},
    replay:()=>{if(enabled)setRevision(v=>v+1);},
    setSleepBypass:(v:boolean)=>{if(enabled)setSleepBypass(v);},
    setCheatOverride:(v:boolean|null)=>{if(enabled)setCheatOverride(v);}
  };
}
