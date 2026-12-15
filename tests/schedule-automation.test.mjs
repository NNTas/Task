// Tests run against the actual TypeScript source, without changing project compiler settings.
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const dir=mkdtempSync(join(tmpdir(),"daystack-tests-"));
after(()=>rmSync(dir,{recursive:true,force:true}));
for(const name of ["day-schedule","schedule-automation"]){
  const source=readFileSync(new URL("../lib/"+name+".ts",import.meta.url),"utf8");
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert.deepEqual(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[]);
  writeFileSync(join(dir,name+".mjs"),compiled.outputText.replace(/from "\.\/day-schedule"/g,'from "./day-schedule.mjs"'));
}
const {matchesAccess,resolveSchedule,validateSchedule,decodeStore}=await import(pathToFileURL(join(dir,"day-schedule.mjs")));
const {currentOccurrence,timerAt}=await import(pathToFileURL(join(dir,"schedule-automation.mjs")));
const at=(hour,min=0,day=15)=>new Date(2026,11,day,hour,min,0,0).getTime();
const login=(hour,min=0)=>({kind:"login",at:at(hour,min)});
const cond={kind:"login",start:"05:00",end:"13:00",includeUnlock:false};
const context=(events,now=at(14),known=true)=>({events,now,known});
const plan=(id,access,blocks=[])=>({id,name:id,weekdays:[],blocks,...(access?{access}:{})});
const block=(action,start="14:00",end="16:00")=>({id:"b",title:"作業",start,end,color:"#306c93",action});
const store=(schedules,manualId=null)=>({version:1,schedules,manualId});
test("login window includes start and excludes end",()=>{
  assert.equal(matchesAccess(cond,context([login(5)])),true);
  assert.equal(matchesAccess(cond,context([login(13)])),false);
  assert.equal(matchesAccess(cond,context([login(4,59)])),false);
});
test("unlock is optional; stale events do not match",()=>{
  const unlock={kind:"unlock",at:at(8)};
  assert.equal(matchesAccess(cond,context([unlock])),false);
  assert.equal(matchesAccess({...cond,includeUnlock:true},context([unlock])),true);
  assert.equal(matchesAccess(cond,context([{kind:"login",at:at(8,0,14)}])),false);
});
test("no-login only after end, and only with session info",()=>{
  const negative={...cond,kind:"no-login"};
  assert.equal(matchesAccess(negative,context([],at(12,59))),false);
  assert.equal(matchesAccess(negative,context([],at(13))),true);
  assert.equal(matchesAccess(negative,context([login(8)])),false);
  assert.equal(matchesAccess(negative,context([],at(14),false)),false);
});
test("login conditions override fallback, manual overrides both",()=>{
  const work=plan("work"),off=plan("off",cond);
  assert.equal(resolveSchedule(store([work,off]),2,context([login(8)])).id,"off");
  assert.equal(resolveSchedule(store([work,off]),2,context([])).id,"work");
  assert.equal(resolveSchedule(store([work,off],"work"),2,context([login(8)])).id,"work");
});
test("two-hour timer and late start use wall-clock deadline",()=>{
  const p=plan("work",null,[block({kind:"timer"})]);
  const event=currentOccurrence(p,at(14));
  assert.equal(timerAt(event,at(14)).remaining,7200);
  assert.equal(timerAt(event,at(14,15)).remaining,6300);
  assert.equal(timerAt(event,at(16)),null);
  assert.equal(currentOccurrence(p,at(16)),null);
});
test("four pomodoro cycles and no overrun",()=>{
  const p=plan("work",null,[block({kind:"pomodoro",work:25,rest:5})]);
  const event=currentOccurrence(p,at(14));
  for(let i=0;i<4;i++){
    const start=at(14)+i*1800000;
    assert.equal(timerAt(event,start).remaining,1500);
    assert.equal(timerAt(event,start).phase,"作業 "+(i+1)+" / 4");
    assert.equal(timerAt(event,start+1500000).remaining,300);
    assert.equal(timerAt(event,start+1500000).phase,"休憩 "+(i+1)+" / 4");
  }
  assert.equal(timerAt(event,at(16)),null);
});
test("overnight occurrence key stable across midnight",()=>{
  const p=plan("night",null,[block({kind:"sleep",grace:2},"23:00","07:00")]);
  const night=currentOccurrence(p,at(23));
  const morning=currentOccurrence(p,at(6,0,16));
  assert.equal(night.key,morning.key);
  assert.equal(morning.end,at(7,0,16));
});
test("24:00 ends at next midnight",()=>{
  const p=plan("late",null,[block({kind:"timer"},"23:00","24:00")]);
  assert.equal(currentOccurrence(p,at(23)).end,at(0,0,16));
});
test("legacy schedules load with sleep disabled and invalid settings rejected",()=>{
  assert.equal(decodeStore(store([plan("old")])).sleepEnabled,false);
  assert.equal(validateSchedule(plan("invalid",null,[block({kind:"sleep",grace:4})]))!==null,true);
  assert.equal(validateSchedule(plan("invalid",null,[block({kind:"pomodoro",work:0,rest:5})]))!==null,true);
  assert.equal(validateSchedule(plan("invalid",{...cond,end:"04:00"}))!==null,true);
});
