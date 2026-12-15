import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { localDateTime, type useDeveloperMode } from "@/hooks/use-developer-mode";

export default function DeveloperPanel({dev,cheatActive}:{dev:ReturnType<typeof useDeveloperMode>;cheatActive:boolean}){
  const [date,setDate]=useState("");
  useEffect(()=>{if(dev.enabled)setDate(localDateTime(dev.now||Date.now()));},[dev.enabled,dev.revision]);
  if(!dev.enabled)return null;
  return <section className="ds-developer-panel" aria-label="開発者モード">
    <div className="ds-developer-heading"><strong>開発者モード ON</strong><span>仮想時刻・テスト用。PCは実際にはスリープしません。</span><Button size="sm" variant="outline" disabled={dev.busy} onClick={()=>void dev.toggle()}>開発者モード終了</Button></div>
    <div className="ds-developer-controls">
      <label>仮想日時 <input type="datetime-local" step="1" value={date} onChange={e=>setDate(e.target.value)}/></label>
      <Button size="sm" disabled={!Number.isFinite(new Date(date).getTime())} onClick={()=>dev.jump(new Date(date).getTime())}>時刻を移動</Button>
      {[-60,-5,-1,1,5,60].map(n=><Button key={n} size="sm" variant="outline" onClick={()=>{dev.advance(n);setDate(localDateTime(Date.now()+dev.offset+n*60000));}}>{n>0?"+":""}{n}分</Button>)}
      <Button size="sm" variant="outline" onClick={dev.reset}>実時刻に戻す</Button>
      <Button size="sm" variant="outline" onClick={dev.replay}>テスト履歴リセット</Button>
      <span className="ds-developer-now">{dev.now?localDateTime(dev.now).replace("T"," "):"—"}</span>
    </div>
    <div className="ds-developer-controls">
      <Button size="sm" variant={dev.sleepBypass?"default":"outline"} onClick={()=>dev.setSleepBypass(!dev.sleepBypass)}>{dev.sleepBypass?"俺は寝ない：ON":"俺は寝ない"}</Button>
      <Button size="sm" variant="outline" onClick={()=>dev.setCheatOverride(false)}>俺は今このアプリ作ってんた</Button>
      <Button size="sm" variant="outline" onClick={()=>dev.setCheatOverride(true)}>チートデイをテスト</Button>
      <Button size="sm" variant="outline" onClick={()=>dev.setCheatOverride(null)}>実際のチートデイ状態に戻す</Button>
      <span>チートデイ: {cheatActive?"有効":"解除中"}（使用回数には影響しません）</span>
    </div>
  </section>;
}
