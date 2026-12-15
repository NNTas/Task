import { useEffect, useState } from "react";
import { getTimerBridge } from "@/lib/timer-window";
export function useStartup(){
  const [enabled,setEnabled]=useState<boolean|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    let disposed=false;
    const api=getTimerBridge();
    if(api)void api.core.invoke<boolean>("daystack_startup_status").then(value=>{if(!disposed)setEnabled(value);}).catch(e=>{if(!disposed)setError("自動起動の状態を確認できません: "+String(e));});
    return()=>{disposed=true;};
  },[]);
  const toggle=async()=>{
    const api=getTimerBridge();
    if(!api||enabled===null||busy)return;
    setBusy(true);setError("");
    try{setEnabled(await api.core.invoke<boolean>("set_daystack_startup",{enabled:!enabled}));}
    catch(e){setError("自動起動の設定に失敗しました: "+String(e));}
    finally{setBusy(false);}
  };
  return {enabled,busy,error,toggle};
}
