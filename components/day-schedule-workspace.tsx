import { useEffect, useState, type CSSProperties } from "react";
import { Plus, Save, Copy, Trash2, ChevronUp, ChevronDown, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import ScheduleClock from "@/components/schedule-clock";
import { COLORS, WEEKDAYS, resolveSchedule, validateSchedule, type DaySchedule, type ScheduleBlock, type ScheduleStore, type AccessContext, type ScheduleAction } from "@/lib/day-schedule";

type Props = { mode: "display" | "settings"; store: ScheduleStore; ready: boolean; error: string; save: (next: ScheduleStore)=>boolean; open: ()=>void; opening: boolean; access: AccessContext; accessStatus: string; virtualNow?:number };
const newId=()=>crypto.randomUUID();
const newSchedule=():DaySchedule=>({id:newId(),name:"新しいスケジュール",weekdays:[],blocks:[]});

export default function DayScheduleWorkspace({mode,store,ready,error,save,open,opening,access,accessStatus,virtualNow}:Props){
  const [draft,setDraft]=useState<DaySchedule|null>(null);
  const [message,setMessage]=useState("");
  const [weekday,setWeekday]=useState(new Date().getDay());
  const [dirty,setDirty]=useState(false);
  const [toolbarHeight,setToolbarHeight]=useState(112);
  useEffect(()=>{
    if(mode!=="settings")return;
    const toolbar=document.querySelector<HTMLElement>(".ds-toolbar-frame");
    if(!toolbar)return;
    const measure=()=>setToolbarHeight(Math.ceil(toolbar.getBoundingClientRect().height));
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(toolbar);
    return()=>observer.disconnect();
  },[mode]);
  // Keep the current draft visible, even before it is complete. Saving still uses full validation.
  const preview=draft?{...draft,name:draft.name.trim()||"名称未入力",blocks:draft.blocks.map(block=>({...block,title:block.title.trim()||"予定名未入力"}))}:null;
  const previewIssue=draft?validateSchedule(draft):null;
  useEffect(()=>{const id=window.setInterval(()=>setWeekday(new Date().getDay()),15000);return()=>window.clearInterval(id);},[]);
  const active=resolveSchedule(store,virtualNow?new Date(virtualNow).getDay():weekday,access);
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
        <div className="ds-schedule-controls"><label>表示スケジュール<select value={store.manualId??""} disabled={!ready} onChange={e=>save({...store,manualId:e.target.value||null})}><option value="">自動選択（条件・曜日）</option>{store.schedules.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><Button onClick={open} disabled={!ready||opening}><ExternalLink size={16}/>別窓で表示</Button></div>
        <p className="ds-schedule-sub">{store.manualId?"手動選択中":active?"条件・曜日から選択中":"条件に一致するスケジュールがありません。設定画面で作成してください。"}</p>
        <ScheduleClock schedule={active} virtualNow={virtualNow}/>
      </Card>
    </main>
  );
  return (
    <main className="ds-schedule-settings-layout" style={{"--ds-preview-top":(toolbarHeight+12)+"px"} as CSSProperties}>
      <div className="ds-schedule-settings-fields">

      <div className="ds-page-intro"><p className="ds-eyebrow">SCHEDULE BUILDER</p><h1>スケジュール設定</h1><p>予定を時間帯ごとに設定し、曜日条件とともに保存します。</p></div>
      {error&&<p className="ds-timer-error" role="alert">{error}</p>}
      <Card className="ds-panel ds-schedule-panel">
        <h2 className="ds-section-heading">自動処理の共通設定</h2>
        <label className="flex items-center gap-2"><input type="checkbox" checked={store.automationEnabled!==false} disabled={!ready} onChange={e=>save({...store,automationEnabled:e.target.checked})}/> スケジュールの自動処理を有効化</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={store.sleepEnabled===true} disabled={!ready} onChange={e=>{if(!e.target.checked||window.confirm("睡眠の予定で、警告と猶予時間の後にPCをスリープさせます。作業を保存し、必要ならキャンセルしてください。有効にしますか？"))save({...store,sleepEnabled:e.target.checked});}}/> 強制睡眠を有効化（初期状態OFF）</label>
        <p className="ds-schedule-sub">{accessStatus}</p>
      </Card>

        <Card className="ds-panel ds-schedule-library">
          <div className="ds-section-heading">保存済みスケジュール</div>
          <Button onClick={add} disabled={!ready}><Plus size={16}/>新規作成</Button>
          <p className="ds-schedule-sub">ログイン条件に一致するものを優先し、同じ種類の条件では上のスケジュールを優先します。</p>
          {store.schedules.map((s,i)=><div key={s.id} className={`ds-schedule-library-item ${draft?.id===s.id?"is-selected":""}`}>
            <button className="ds-schedule-library-name" onClick={()=>edit(s)}><strong>{s.name}</strong><small>{s.weekdays.length?WEEKDAYS.filter((_,d)=>s.weekdays.includes(d)).join("・"):"予備（曜日未指定）"} · {s.blocks.length}件</small></button>
            <div className="flex gap-1"><button className="ds-icon-button" aria-label="優先度を上げる" disabled={!ready||i===0} onClick={()=>reorder(i,-1)}><ChevronUp size={15}/></button><button className="ds-icon-button" aria-label="優先度を下げる" disabled={!ready||i===store.schedules.length-1} onClick={()=>reorder(i,1)}><ChevronDown size={15}/></button><button className="ds-icon-button" aria-label="複製" disabled={!ready} onClick={()=>duplicate(s)}><Copy size={15}/></button><button className="ds-icon-button" aria-label="削除" disabled={!ready} onClick={()=>remove(s.id)}><Trash2 size={15}/></button></div>
          </div>)}
        </Card>
        <Card className="ds-panel ds-schedule-panel">
          {!draft?<div className="ds-empty">新規作成、または保存済みスケジュールを選択してください。</div>:<>
            <label className="ds-schedule-label">スケジュール名<Input value={draft.name} onChange={e=>change({name:e.target.value})} maxLength={100}/></label>
            <div><div className="ds-section-heading">適用曜日</div><div className="ds-weekdays">{WEEKDAYS.map((day,i)=><button key={day} type="button" aria-pressed={draft.weekdays.includes(i)} onClick={()=>change({weekdays:draft.weekdays.includes(i)?draft.weekdays.filter(d=>d!==i):[...draft.weekdays,i]})}>{day}</button>)}</div><p className="ds-schedule-sub">曜日を選択しない場合、他の条件が一致しない日に適用します。</p></div>
            <div className="ds-schedule-rule">
              <h3 className="ds-section-heading">ログイン条件</h3>
              <select aria-label="ログイン条件" value={draft.access?.kind??"none"} onChange={e=>{const kind=e.target.value;if(kind==="login"||kind==="no-login")change({access:{kind,start:draft.access?.start??"05:00",end:draft.access?.end??"13:00",includeUnlock:draft.access?.includeUnlock??true}});else change({access:undefined});}}>
                <option value="none">指定なし</option><option value="login">指定時間内にログインした</option><option value="no-login">指定時間内にログインがなかった（終了後）</option>
              </select>
              {draft.access&&<div className="ds-rule-fields">
                <label>開始<input type="time" value={draft.access.start} onChange={e=>change({access:{...draft.access!,start:e.target.value}})}/></label>
                <label>終了<input type="time" value={draft.access.end} onChange={e=>change({access:{...draft.access!,end:e.target.value}})}/></label>
                <label><input type="checkbox" checked={draft.access.includeUnlock} onChange={e=>change({access:{...draft.access!,includeUnlock:e.target.checked}})}/> ロック解除も含める</label>
              </div>}
              <p className="ds-schedule-sub">曜日とログイン条件は両方を満たす必要があります。曜日未指定は全曜日です。ログインなしは終了時刻以降の推定です。</p>
            </div>
            <div className="ds-section-heading">時間帯と予定</div>
            <p className="ds-schedule-sub">終了時刻が開始より早い場合は、同じ24時間表の0時前後に分割します。24:00は一日の終わりです。</p>
            <div className="ds-schedule-blocks">{draft.blocks.map((block,i)=><div className="ds-schedule-block" key={block.id}>
              <span className="ds-schedule-index">{i+1}</span><Input aria-label="予定名" placeholder="予定名" value={block.title} maxLength={100} onChange={e=>updateBlock(block.id,{title:e.target.value})}/>
              <label>開始<input type="time" value={block.start} onChange={e=>updateBlock(block.id,{start:e.target.value})}/></label>
              <label>終了<input type="time" value={block.end==="24:00"?"00:00":block.end} onChange={e=>updateBlock(block.id,{end:e.target.value})}/><button type="button" className="ds-end-of-day" aria-pressed={block.end==="24:00"} onClick={()=>updateBlock(block.id,{end:block.end==="24:00"?"00:00":"24:00"})}>24:00</button></label>
              <input type="color" aria-label="予定の色" value={block.color} onChange={e=>updateBlock(block.id,{color:e.target.value})}/><button className="ds-icon-button" aria-label="予定を削除" onClick={()=>change({blocks:draft.blocks.filter(b=>b.id!==block.id)})}><Trash2 size={16}/></button>
              <div className="ds-block-action">
                <label>自動処理<select value={block.action?.kind??"none"} onChange={e=>{
                  const kind=e.target.value as ScheduleAction["kind"];
                  const action:ScheduleAction=kind==="sleep"?{kind,grace:1}:kind==="pomodoro"?{kind,work:25,rest:5}:{kind};
                  updateBlock(block.id,{action});
                }}><option value="none">なし</option><option value="alarm">開始・終了アラーム</option><option value="timer">時間帯の長さのタイマー</option><option value="pomodoro">ポモドーロ自動繰返し</option><option value="sleep">強制睡眠</option></select></label>
                {block.action?.kind==="sleep"&&<label>猶予<select value={block.action.grace} onChange={e=>updateBlock(block.id,{action:{kind:"sleep",grace:Number(e.target.value)}})}>{[1,2,3].map(n=><option key={n} value={n}>{n}分</option>)}</select></label>}
                {block.action?.kind==="pomodoro"&&<><label>作業（分）<Input type="number" min={1} max={180} value={block.action.work} onChange={e=>updateBlock(block.id,{action:{kind:"pomodoro",work:Number(e.target.value),rest:block.action?.kind==="pomodoro"?block.action.rest:5}})}/></label><label>休憩（分）<Input type="number" min={1} max={60} value={block.action.rest} onChange={e=>updateBlock(block.id,{action:{kind:"pomodoro",work:block.action?.kind==="pomodoro"?block.action.work:25,rest:Number(e.target.value)}})}/></label></>}
              </div>
            </div>)}</div>
            <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>change({blocks:[...draft.blocks,{id:newId(),start:"08:00",end:"09:00",title:"",color:COLORS[draft.blocks.length%COLORS.length]}]})}><Plus size={16}/>時間帯を追加</Button><Button onClick={saveDraft} disabled={!ready}><Save size={16}/>保存</Button>{dirty&&<span className="ds-schedule-sub self-center">未保存の変更あり</span>}</div>
            {message&&<p role="status" className="ds-schedule-message">{message}</p>}
          </>}
        </Card>

      </div>
      <aside className="ds-schedule-preview-column" aria-label="編集中のスケジュールプレビュー">
        <Card className="ds-panel ds-schedule-preview-card">
          <h2 className="ds-section-heading">プレビュー</h2>
          <p className="ds-schedule-sub">{draft?"編集中の内容をリアルタイム表示":"スケジュールを選択するとここに表示されます。"}</p>
          {previewIssue&&<p className="ds-preview-note" role="status">{previewIssue}（プレビューは参考表示）</p>}
          <ScheduleClock schedule={preview} compact virtualNow={virtualNow}/>
        </Card>
      </aside>
    </main>
  );
}
