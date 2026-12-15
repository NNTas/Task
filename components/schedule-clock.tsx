import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import { formatMinute, getCurrentSegment, normalizeBlocks, type DaySchedule } from "@/lib/day-schedule";

function point(minute: number, radius: number) {
  const angle = minute / 1440 * Math.PI * 2 - Math.PI / 2;
  return { x: 180 + Math.cos(angle) * radius, y: 180 + Math.sin(angle) * radius };
}

export default function ScheduleClock({ schedule, compact = false, virtualNow }: { schedule: DaySchedule | null; compact?: boolean; virtualNow?:number }) {
  const [realNow, setNow] = useState<Date | null>(null);
  const now=virtualNow?new Date(virtualNow):realNow;
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const minute = now ? now.getHours() * 60 + now.getMinutes() : 0;
  const segments = normalizeBlocks(schedule?.blocks ?? []);
  const current = now ? getCurrentSegment(segments, minute) : null;
  const hand = point(minute, 146);
  const duration = segments.reduce((sum, item) => sum + item.end - item.start, 0);
  return (
    <div className={`ds-schedule-clock ${compact ? "ds-schedule-compact" : ""}`}>
      <div className="ds-schedule-dial">
        <svg viewBox="0 0 360 360" role="img" aria-label="0時から24時の円形スケジュール">
          <circle cx="180" cy="180" r="117" fill="none" stroke="var(--ds-border)" strokeWidth="48" />
          {segments.map(item => (
            <circle key={item.id + "-" + item.start} cx="180" cy="180" r="117" fill="none" pathLength="1440" stroke={item.color} strokeWidth="48" strokeDasharray={`${item.end-item.start} ${1440-(item.end-item.start)}`} strokeDashoffset={-item.start} transform="rotate(-90 180 180)">
              <title>{formatMinute(item.start)}–{formatMinute(item.end)} {item.title}</title>
            </circle>
          ))}
          {Array.from({length:24},(_,hour)=>{
            const a=point(hour*60,145), b=point(hour*60,hour%6===0?153:149), label=point(hour*60,164);
            return <g key={hour}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--ds-muted)" strokeWidth={hour%6===0?2:1}/><text x={label.x} y={label.y} dominantBaseline="middle" textAnchor="middle" fill="var(--ds-muted)" fontSize={hour%6===0?12:9} fontWeight={hour%6===0?700:400}>{hour}</text></g>;
          })}
          {segments.filter(item=>item.end-item.start>=100).map(item=>{
            const label=point((item.start+item.end)/2,117);
            return <text key={"label-"+item.id+"-"+item.start} x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize="10" fontWeight="600" pointerEvents="none">{Array.from(item.title).slice(0,5).join("")}{Array.from(item.title).length>5?"…":""}</text>;
          })}
          {now && <g><line x1="180" y1="180" x2={hand.x} y2={hand.y} stroke="var(--ds-surface)" strokeWidth="5" strokeLinecap="round"/><line x1="180" y1="180" x2={hand.x} y2={hand.y} stroke="var(--ds-text)" strokeWidth="2" strokeLinecap="round"/><circle cx="180" cy="180" r="4" fill="var(--ds-text)"/></g>}
          <circle cx="180" cy="180" r="81" fill="var(--ds-surface)" stroke="var(--ds-border)" />
          <text x="180" y="155" textAnchor="middle" fill="var(--ds-muted)" fontSize="11">現在時刻</text>
          <text x="180" y="182" textAnchor="middle" fill="var(--ds-text)" fontSize="29" fontWeight="700">{now?formatMinute(minute):"--:--"}</text>
          <text x="180" y="207" textAnchor="middle" fill="var(--ds-muted)" fontSize="12">{current ? Array.from(current.title).slice(0,11).join("")+(Array.from(current.title).length>11?"…":"") : "予定なし"}</text>
        </svg>
      </div>
      <div className="ds-schedule-details">
        <h3>{schedule?.name ?? "スケジュール未設定"}</h3>
        <p className="ds-schedule-sub"><Clock3 size={14}/> 設定済み {Math.floor(duration/60)}時間{duration%60?duration%60+"分":""} / 24時間</p>
        <div className="ds-schedule-legend">
          {segments.length===0 && <p className="ds-schedule-sub">予定がありません。</p>}
          {segments.map(item=><div key={item.id+"-"+item.start} className={`ds-schedule-legend-row ${current?.id===item.id&&current.start===item.start?"is-current":""}`}><i style={{background:item.color}}/><span className="ds-schedule-time">{formatMinute(item.start)}–{formatMinute(item.end)}</span><span>{item.title}</span></div>)}
        </div>
      </div>
    </div>
  );
}
