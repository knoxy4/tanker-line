import { useHud } from './store';

function Readout({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col rounded bg-black/55 px-3 py-1.5 font-mono text-emerald-100 shadow">
      <span className="text-[10px] tracking-[0.2em] text-emerald-300/70">{label}</span>
      <span className="text-lg leading-tight tabular-nums">{value}</span>
    </div>
  );
}

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function Hud() {
  const payload = useHud((s) => s.payload);
  const airspeed = useHud((s) => s.airspeed);
  const windDeg = useHud((s) => s.windDeg);
  const windKts = useHud((s) => s.windKts);
  const burnedPct = useHud((s) => s.burnedPct);
  const timeSec = useHud((s) => s.timeSec);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3">
      <div className="flex gap-2">
        <Readout label="PAYLOAD" value={`${Math.round(payload)} gal`} />
        <Readout label="AIRSPEED" value={`${Math.round(airspeed)} kt`} />
        <Readout label="WIND" value={`${String(Math.round(windDeg)).padStart(3, '0')}° ${Math.round(windKts)} kt`} />
        <Readout label="BURNED" value={`${burnedPct.toFixed(1)} %`} />
        <Readout label="TIMER" value={fmtTime(timeSec)} />
      </div>
      <div className="self-end font-mono text-[10px] tracking-widest text-emerald-300/50">TANKER LINE · M1 SCAFFOLD</div>
    </div>
  );
}
