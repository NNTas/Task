import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
const dir=mkdtempSync(join(tmpdir(),"daystack-cheat-"));
after(()=>rmSync(dir,{recursive:true,force:true}));
for(const name of ["day-schedule","cheat-day"]){
  const source=readFileSync(new URL("../lib/"+name+".ts",import.meta.url),"utf8");
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert.deepEqual(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[]);
  writeFileSync(join(dir,name+".mjs"),compiled.outputText.replace(/from "\.\/day-schedule"/g,'from "./day-schedule.mjs"'));
}
const {cheatStatus,consumeCheat,decodeCheat,cheatWakeAt,idleWarningDue}=await import(pathToFileURL(join(dir,"cheat-day.mjs")));
const at=(day,h=12,m=0,month=11)=>new Date(2026,month,day,h,m).getTime();
const base={days:[]};
test("monthly limit and duplicate day",()=>{
  const one=consumeCheat(base,at(15)),two=consumeCheat(one,at(16));
  assert.equal(cheatStatus(one,at(15)).remaining,1);
  assert.equal(consumeCheat(one,at(15)),one);
  assert.equal(cheatStatus(two,at(16)).remaining,0);
  assert.equal(consumeCheat(two,at(17)),null);
  assert.equal(cheatStatus(two,at(17)).active,false);
});
test("month rollover and ledger validation",()=>{
  assert.equal(cheatStatus({days:["2026-11-01","2026-11-02"]},at(1)).remaining,2);
  assert.deepEqual(decodeCheat({days:["2026-12-01","2026-12-01"]}),{days:["2026-12-01"]});
  assert.equal(decodeCheat({days:["wrong"]}),null);
});
const schedule={version:1,manualId:null,schedules:[{id:"a",name:"a",weekdays:[],blocks:[{id:"s",title:"睡眠",start:"23:00",end:"07:00",color:"#306c93",action:{kind:"sleep",grace:1}}]}]};
test("bedtime wake, overnight sleep guard, and midnight fallback",()=>{
  const context={known:true,now:at(15),events:[]};
  assert.equal(cheatWakeAt(schedule,context,at(15,15)),at(15,23));
  assert.equal(cheatWakeAt(schedule,context,at(15,23,1)),at(15,23,1));
  assert.equal(cheatWakeAt(schedule,context,at(15,6)),at(15,6));
  assert.equal(cheatWakeAt({...schedule,schedules:[]},context,at(15,15)),at(16,0));
});
test("idle threshold and repeat",()=>{
  assert.equal(idleWarningDue(300000,1000,301000,5,0),true);
  assert.equal(idleWarningDue(299999,1000,301000,5,0),false);
  assert.equal(idleWarningDue(500000,1000,2000,5,0),false);
  assert.equal(idleWarningDue(500000,1000,350000,5,301000),false);
  assert.equal(idleWarningDue(500000,1000,361000,5,301000),true);
});
