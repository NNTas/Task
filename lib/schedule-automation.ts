import { localDay, parseTime, type DaySchedule, type ScheduleAction } from "./day-schedule";

export type Occurrence = { key: string; title: string; start: number; end: number; action: ScheduleAction };
export type ScheduledTimer = { occurrence: Occurrence; remaining: number; label: string; phase: string };
export function currentOccurrence(schedule: DaySchedule | null, now: number): Occurrence | null {
  if (!schedule) return null;
  const date = new Date(now), minute = date.getHours()*60+date.getMinutes();
  for (const block of schedule.blocks) {
    const start = parseTime(block.start), end = parseTime(block.end,true);
    if (start === null || end === null || start === end || !block.action || block.action.kind === "none") continue;
    const overnight = end < start;
    if (overnight ? minute < start && minute >= end : minute < start || minute >= end) continue;
    const startDate = new Date(date);
    if (overnight && minute < end) startDate.setDate(startDate.getDate()-1);
    startDate.setHours(Math.floor(start/60), start%60, 0, 0);
    const endDate = new Date(startDate);
    if (overnight || end===1440) endDate.setDate(endDate.getDate()+1);
    endDate.setHours(end===1440?0:Math.floor(end/60),end%60,0,0);
    return {key:JSON.stringify([schedule.id,block.id,localDay(startDate),block.start,block.end]),title:block.title,start:startDate.getTime(),end:endDate.getTime(),action:block.action};
  }
  return null;
}

export function timerAt(occurrence: Occurrence, now: number): ScheduledTimer | null {
  if(now<occurrence.start||now>=occurrence.end)return null;
  const action=occurrence.action;
  if(action.kind==="timer")return {occurrence,remaining:Math.ceil((occurrence.end-now)/1000),label:occurrence.title,phase:"作業"};
  if(action.kind!=="pomodoro")return null;
  const work=action.work*60000,rest=action.rest*60000,cycle=work+rest;
  const elapsed=now-occurrence.start, index=Math.floor(elapsed/cycle), offset=elapsed%cycle;
  const working=offset<work;
  const phaseEnd=Math.min(occurrence.end,occurrence.start+index*cycle+(working?work:cycle));
  return {occurrence,remaining:Math.ceil((phaseEnd-now)/1000),label:occurrence.title,phase:(working?"作業":"休憩")+" "+(index+1)+" / "+Math.ceil((occurrence.end-occurrence.start)/cycle)};
}
