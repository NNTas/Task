import { localDay, parseTime, resolveSchedule, type AccessContext, type ScheduleStore } from "./day-schedule";

export const CHEAT_LIMIT = 2;
export type CheatLedger = { days: string[] };
export const EMPTY_CHEAT: CheatLedger = { days: [] };

export function decodeCheat(value: unknown): CheatLedger | null {
  if (!value || typeof value !== "object") return null;
  const days = (value as CheatLedger).days;
  if (!Array.isArray(days) || !days.every(day => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day))) return null;
  return { days: Array.from(new Set(days)).sort() };
}

export function cheatStatus(ledger: CheatLedger, now: number) {
  const today = localDay(now);
  const used = ledger.days.filter(day => day.slice(0,7) === today.slice(0,7)).length;
  return { today, active: ledger.days.includes(today), remaining: Math.max(0, CHEAT_LIMIT-used) };
}

export function consumeCheat(ledger: CheatLedger, now: number): CheatLedger | null {
  const status = cheatStatus(ledger, now);
  if (status.active) return ledger;
  if (!status.remaining) return null;
  return {days: [...ledger.days, status.today].sort()};
}

// Next bedtime on the selected day's clock; midnight restores ordinary operation.
export function cheatWakeAt(store: ScheduleStore, access: AccessContext, now: number): number {
  const date = new Date(now);
  const midnight = new Date(date.getFullYear(),date.getMonth(),date.getDate()+1).getTime();
  const schedule = resolveSchedule(store,date.getDay(),{...access,now});
  let wake = midnight;
  const minute = date.getHours()*60+date.getMinutes();
  for(const block of schedule?.blocks ?? []) {
    if(block.action?.kind !== "sleep") continue;
    const start = parseTime(block.start), end = parseTime(block.end,true);
    if(start === null || end === null || start === end)continue;
    const sleeping = end < start ? minute >= start || minute < end : minute >= start && minute < end;
    if(sleeping)return now;
    const at = new Date(date.getFullYear(),date.getMonth(),date.getDate(),Math.floor(start/60),start%60).getTime();
    if(at >= now) wake=Math.min(wake,at);
  }
  return wake;
}

export function idleWarningDue(idleMs:number, runningSince:number, now:number, minutes:number, lastWarning:number):boolean {
  const threshold = minutes * 60000;
  return Number.isFinite(idleMs) && idleMs >= threshold && now-runningSince >= threshold &&
    (lastWarning === 0 || now-lastWarning >= 60000);
}
