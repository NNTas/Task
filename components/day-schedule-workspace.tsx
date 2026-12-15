import { useEffect, useState } from "react";
import { Plus, Save, Copy, Trash2, ChevronUp, ChevronDown, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import ScheduleClock from "@/components/schedule-clock";
import { COLORS, WEEKDAYS, resolveSchedule, validateSchedule, type DaySchedule, type ScheduleBlock, type ScheduleStore } from "@/lib/day-schedule";

type Props = { mode: "display" | "settings"; store: ScheduleStore; ready: boolean; error: string; save: (next: ScheduleStore)=>boolean; open: ()=>void; opening: boolean };
const newId=()=>crypto.randomUUID();
const newSchedule=():DaySchedule=>({id:newId(),name:"新しいスケジュール",weekdays:[],blocks:[]});

export default function DayScheduleWorkspace({mode,store,ready,error,save,open,opening}:Props){
  const [draft,setDraft]=useState<DaySchedule|null>(null);
  const [message,setMessage]=useState("");
  const [weekday,setWeekday]=useState(new Date().getDay());
  const [dirty,setDirty]=useState(false);
  useEffect(()=>{const id=window.setInterval(()=>setWeekday(new Date().getDay()),15000);return()=>window.clearInterval(id);},[]);
  const active=resolveSchedule(store,weekday);
  const edit=(schedule:DaySchedule)=>{
    if(dirty&&!window.confirm("未保存の変更を破棄しますか？"))return;
    setDraft({...schedule,weekdays:[...schedule.weekdays],blocks:schedule.blocks.map(b=>({...b}))});setDirty(false);setMessage("");
  };
  const change=(updates:Partial<DaySchedule>)=>{setDraft(prev=>prev?{...prev,...updates}:prev);setDirty(true);setMessage("");};
  const updateBlock=(id:string,updates:Partial<ScheduleBlock>)=>{if(draft)change({blocks:draft.blocks.map(b=>b.id===id?{...b,...updates}:b)});};
  const saveDraft=()=>{
    if(!draft)return;
    const issue=validateSchedule(draft);
    if(issue){setMessage(issue);return;}
    const updated={...draft,name:draft.name.trim(),blocks:draft.blocks.map(b=>({...b,title:b.title.trim()}))};
    const exists=store.schedules.some(s=>s.id===draft.id);
    if(save({...store,schedules:exists?store.schedules.map(s=>s.id===draft.id?updated:s):[...store.schedules,updated]})){setDraft(updated);setDirty(false);setMessage("保存しました。");}
  };
  const duplicate = (schedule: DaySchedule) => {
    if (dirty && !window.confirm("未保存の変更を破棄しますか？")) return;
    setDraft({
      ...schedule,
      id: newId(),
      name: schedule.name + "（コピー）",
      weekdays: [...schedule.weekdays],
      blocks: schedule.blocks.map(block => ({ ...block, id: newId() })),
    });
    setDirty(true);
    setMessage("");
  };
  const remove=(id:string)=>{
    if(!window.confirm("このスケジュールを削除しますか？"))return;
    if(save({...store,schedules:store.schedules.filter(s=>s.id!==id),manualId:store.manualId===id?null:store.manualId})){
      if(draft?.id===id){setDraft(null);setDirty(false);}setMessage("");
    }
  };
  const reorder=(index:number,step:number)=>{
    const next=[...store.schedules],target=index+step;
    if(target<0||target>=next.length)return;
    [next[index],next[target]]=[next[target],next[index]];
    save({...store,schedules:next});
  };
  const add=()=>{
    if(dirty&&!window.confirm("未保存の変更を破棄しますか？"))return;
    setDraft(newSchedule());setDirty(true);setMessage("");
  };
  if(mode==="display")return (
    <main className="ds-content">
      <div className="ds-page-intro"><p className="ds-eyebrow">DAY SCHEDULE</p><h1>スケジュール表示</h1><p>24時間の予定と現在の時間帯を確認できます。</p></div>
      {error&&<p className="ds-timer-error" role="alert">{error}</p>}
      <Card className="ds-panel ds-schedule-panel">
        <div className="ds-schedule-controls"><label>表示スケジュール<select value={store.manualId??""} disabled={!ready} onChange={e=>save({...store,manualId:e.target.value||null})}><option value="">自動選択（曜日）</option>{store.schedules.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><Button onClick={open} disabled={!ready||opening}><ExternalLink size={16}/>別窓で表示</Button></div>
        <p className="ds-schedule-sub">{store.manualId?"手動選択中":active?"曜日条件から選択中":"条件に一致するスケジュールがありません。設定画面で作成してください。"}</p>
        <ScheduleClock schedule={active}/>
      </Card>
    </main>
  );
  return (
    <main className="ds-content">
      <div className="ds-page-intro"><p className="ds-eyebrow">SCHEDULE BUILDER</p><h1>スケジュール設定</h1><p>予定を時間帯ごとに設定し、曜日条件とともに保存します。</p></div>
      {error&&<p className="ds-timer-error" role="alert">{error}</p>}
      <div className="ds-schedule-editor">
        <Card className="ds-panel ds-schedule-library">
          <div className="ds-section-heading">保存済みスケジュール</div>
          <Button onClick={add} disabled={!ready}><Plus size={16}/>新規作成</Button>
          <p className="ds-schedule-sub">同じ曜日に一致する場合は、上のスケジュールを優先します。曜日未指定は予備です。</p>
          {store.schedules.map((s,i)=><div key={s.id} className={`ds-schedule-library-item ${draft?.id===s.id?"is-selected":""}`}>
            <button className="ds-schedule-library-name" onClick={()=>edit(s)}><strong>{s.name}</strong><small>{s.weekdays.length?WEEKDAYS.filter((_,d)=>s.weekdays.includes(d)).join("・"):"予備（曜日未指定）"} · {s.blocks.length}件</small></button>
            <div className="flex gap-1"><button className="ds-icon-button" aria-label="優先度を上げる" disabled={!ready||i===0} onClick={()=>reorder(i,-1)}><ChevronUp size={15}/></button><button className="ds-icon-button" aria-label="優先度を下げる" disabled={!ready||i===store.schedules.length-1} onClick={()=>reorder(i,1)}><ChevronDown size={15}/></button><button className="ds-icon-button" aria-label="複製" disabled={!ready} onClick={()=>duplicate(s)}><Copy size={15}/></button><button className="ds-icon-button" aria-label="削除" disabled={!ready} onClick={()=>remove(s.id)}><Trash2 size={15}/></button></div>
          </div>)}
        </Card>
        <Card className="ds-panel ds-schedule-panel">
          {!draft?<div className="ds-empty">新規作成、または保存済みスケジュールを選択してください。</div>:<>
            <label className="ds-schedule-label">スケジュール名<Input value={draft.name} onChange={e=>change({name:e.target.value})} maxLength={100}/></label>
            <div><div className="ds-section-heading">適用曜日</div><div className="ds-weekdays">{WEEKDAYS.map((day,i)=><button key={day} type="button" aria-pressed={draft.weekdays.includes(i)} onClick={()=>change({weekdays:draft.weekdays.includes(i)?draft.weekdays.filter(d=>d!==i):[...draft.weekdays,i]})}>{day}</button>)}</div><p className="ds-schedule-sub">曜日を選択しない場合、他の条件が一致しない日に適用します。</p></div>
            <div className="ds-section-heading">時間帯と予定</div>
            <p className="ds-schedule-sub">終了時刻が開始より早い場合は、同じ24時間表の0時前後に分割します。24:00は一日の終わりです。</p>
            <div className="ds-schedule-blocks">{draft.blocks.map((block,i)=><div className="ds-schedule-block" key={block.id}>
              <span className="ds-schedule-index">{i+1}</span><Input aria-label="予定名" placeholder="予定名" value={block.title} maxLength={100} onChange={e=>updateBlock(block.id,{title:e.target.value})}/>
              <label>開始<input type="time" value={block.start} onChange={e=>updateBlock(block.id,{start:e.target.value})}/></label>
              <label>終了<input type="time" value={block.end==="24:00"?"00:00":block.end} onChange={e=>updateBlock(block.id,{end:e.target.value})}/><button type="button" className="ds-end-of-day" aria-pressed={block.end==="24:00"} onClick={()=>updateBlock(block.id,{end:block.end==="24:00"?"00:00":"24:00"})}>24:00</button></label>
              <input type="color" aria-label="予定の色" value={block.color} onChange={e=>updateBlock(block.id,{color:e.target.value})}/><button className="ds-icon-button" aria-label="予定を削除" onClick={()=>change({blocks:draft.blocks.filter(b=>b.id!==block.id)})}><Trash2 size={16}/></button>
            </div>)}</div>
            <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>change({blocks:[...draft.blocks,{id:newId(),start:"08:00",end:"09:00",title:"",color:COLORS[draft.blocks.length%COLORS.length]}]})}><Plus size={16}/>時間帯を追加</Button><Button onClick={saveDraft} disabled={!ready}><Save size={16}/>保存</Button>{dirty&&<span className="ds-schedule-sub self-center">未保存の変更あり</span>}</div>
            {message&&<p role="status" className="ds-schedule-message">{message}</p>}
            <div className="ds-section-heading">プレビュー</div>
            {validateSchedule(draft)?<p className="ds-schedule-sub">有効な時間帯を設定するとプレビューが表示されます。</p>:<ScheduleClock schedule={draft}/>}
          </>}
        </Card>
      </div>
    </main>
  );
}
