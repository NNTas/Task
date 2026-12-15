export type ScheduleBlock = { id: string; start: string; end: string; title: string; color: string };
export type DaySchedule = { id: string; name: string; weekdays: number[]; blocks: ScheduleBlock[] };
export type ScheduleStore = { version: 1; schedules: DaySchedule[]; manualId: string | null };
export type ScheduleSegment = { start: number; end: number; title: string; color: string; id: string };
export const SCHEDULE_KEY = "daystack.daySchedules.v1";
export const SCHEDULE_EVENTS = { ready: "daystack-schedule-ready", state: "daystack-schedule-state" } as const;
export const SCHEDULE_LABEL = "day-schedule";
export const COLORS = ["#306c93","#217e73","#745a9f","#ad692d","#b34e62","#557845","#596d91","#9b6050"];
export const WEEKDAYS = ["日","月","火","水","木","金","土"];
export const EMPTY_STORE: ScheduleStore = { version: 1, schedules: [], manualId: null };

export function parseTime(value: string, allowEnd = false): number | null {
  if (allowEnd && value==="24:00") return 1440;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [h,m]=value.split(":").map(Number);
  return h*60+m;
}

export function formatMinute(value: number): string {
  return String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");
}

export function normalizeBlocks(blocks: ScheduleBlock[]): ScheduleSegment[] {
  const result: ScheduleSegment[]=[];
  for(const block of blocks){
    const start=parseTime(block.start),end=parseTime(block.end,true);
    if(start===null||end===null||start===end||!block.title.trim()) continue;
    const segment={title:block.title.trim(),color:block.color,id:block.id};
    if(end>start) result.push({...segment,start,end});
    else {result.push({...segment,start,end:1440});if(end>0) result.push({...segment,start:0,end});}
  }
  return result.sort((a,b)=>a.start-b.start||a.end-b.end);
}

export function validateSchedule(schedule: DaySchedule): string | null {
  if(!schedule.name.trim()) return "スケジュール名を入力してください。";
  for(let i=0;i<schedule.blocks.length;i++){
    const block=schedule.blocks[i];
    const start=parseTime(block.start),end=parseTime(block.end,true);
    if(!block.title.trim()) return `${i+1}番目の予定名を入力してください。`;
    if(start===null||end===null||start===end) return `${i+1}番目の時刻を確認してください（開始と終了は別の時刻にしてください）。`;
    if(!/^#[0-9a-f]{6}$/i.test(block.color)) return `${i+1}番目の色が無効です。`;
  }
  const segments=normalizeBlocks(schedule.blocks);
  for(let i=1;i<segments.length;i++) if(segments[i].start<segments[i-1].end) return `「${segments[i-1].title}」と「${segments[i].title}」の時間が重複しています。`;
  return null;
}

export function resolveSchedule(store: ScheduleStore, weekday: number): DaySchedule | null {
  if(store.manualId){
    const selected=store.schedules.find(s=>s.id===store.manualId);
    if(selected)return selected;
  }
  return store.schedules.find(s=>s.weekdays.includes(weekday))??store.schedules.find(s=>s.weekdays.length===0)??null;
}

export function getCurrentSegment(segments: ScheduleSegment[], minute: number): ScheduleSegment | null {
  return segments.find(s=>minute>=s.start&&minute<s.end)??null;
}

export function decodeStore(value: unknown): ScheduleStore | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Partial<ScheduleStore>;
  if(data.version!==1||!Array.isArray(data.schedules))return null;
  const ids=new Set<string>();
  for(const s of data.schedules){
    if(!s||typeof s.id!=="string"||ids.has(s.id)||typeof s.name!=="string"||!Array.isArray(s.weekdays)||!s.weekdays.every(d=>Number.isInteger(d)&&d>=0&&d<=6)||!Array.isArray(s.blocks))return null;
    ids.add(s.id);
    const blocks=new Set<string>();
    for(const x of s.blocks){
      if(!x||typeof x.id!=="string"||blocks.has(x.id)||typeof x.title!=="string"||typeof x.start!=="string"||typeof x.end!=="string"||typeof x.color!=="string")return null;
      blocks.add(x.id);
    }
    if(validateSchedule(s))return null;
  }
  if(data.manualId!==null&&typeof data.manualId!=="string")return null;
  return {version:1,schedules:data.schedules,manualId:typeof data.manualId === "string" && ids.has(data.manualId)?data.manualId:null};
}
