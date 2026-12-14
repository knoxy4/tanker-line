import { useState, type ReactNode } from 'react';
import { asset } from './gridCanvas';
import { HeroSim } from './HeroSim';
import { Sandbox } from './Sandbox';

const REPO = 'https://github.com/knoxy4/tanker-line';
const PLAY = `${import.meta.env.BASE_URL}play/`;
const ARCADE = `${import.meta.env.BASE_URL}arcade/`;
const CAPTURE = `${import.meta.env.BASE_URL}capture/`;

export function Landing() {
  const [status, setStatus] = useState('T+0:00');
  if (new URLSearchParams(window.location.search).has('bare')) {
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-[#0b0f0c]">
        <HeroSim />
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-[#0b0f0c] font-sans text-emerald-50 antialiased">
      <Hero status={status} setStatus={setStatus} />
      <Loop />
      <Section id="sandbox" kicker="Try it" title="Box the fire with a mouse">
        <p className="mb-6 max-w-2xl text-emerald-100/75">
          Before there's a plane, there's this. The whole game hangs on one question: is reading the fire and placing a
          limited line under a wind shift tense and fun? Drag to lay retardant. You get one load, and it takes twelve
          seconds to reload. Watch for the wind shift.
        </p>
        <Sandbox />
        <p className="mt-3 font-mono text-xs text-emerald-100/45">
          Prototype. The numbers are untuned and this is exactly the thing being play-tested.
        </p>
      </Section>
      <Model />
      <Roadmap />
      <Footer />
    </div>
  );
}

function Hero({ status, setStatus }: { status: string; setStatus: (s: string) => void }) {
  // ?social renders the hero as a share card: no nav, no buttons.
  const social = new URLSearchParams(window.location.search).has('social');
  return (
    <header className="relative h-[92vh] min-h-[560px] overflow-hidden">
      <HeroSim onStatus={setStatus} />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b0f0c] from-25% via-[#0b0f0c]/60 via-45% to-transparent to-70%" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#0b0f0c] to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#0b0f0c] to-transparent" />
      <nav className={`absolute inset-x-0 top-0 ${social ? 'hidden' : ''} flex items-center justify-between px-6 py-5 md:px-12`}>
        <span className="font-mono text-sm font-semibold tracking-[0.35em] text-orange-300">TANKER LINE</span>
        <div className="flex gap-5 font-mono text-xs tracking-widest text-emerald-100/70">
          <a className="hover:text-white" href="#loop">LOOP</a>
          <a className="hover:text-white" href={ARCADE}>ARCADE</a>
          <a className="hover:text-white" href={CAPTURE}>CAPTURE</a>
          <a className="hover:text-white" href="#sandbox">SANDBOX</a>
          <a className="hover:text-white" href="#model">MODEL</a>
          <a className="hover:text-white" href={REPO}>GITHUB</a>
        </div>
      </nav>
      <div className="relative flex h-full max-w-3xl flex-col justify-center px-6 md:px-12">
        <div className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-orange-400/30 bg-orange-500/10 px-3 py-1 font-mono text-[11px] tracking-widest text-orange-200">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-400" /> IN DEVELOPMENT · OPEN SOURCE
        </div>
        <h1 className="text-5xl font-black leading-[0.95] tracking-tight md:text-7xl">
          Read the fire.
          <br />
          <span className="bg-gradient-to-r from-orange-300 via-orange-500 to-rose-500 bg-clip-text text-transparent">Lay the line</span>
          <br />
          before the wind turns.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-emerald-100/80">
          A top-down aerial firefighting game. You fly the tanker, but the plane is only how you get there. The game is
          guessing where the fire goes next.
        </p>
        {social ? (
          <div className="mt-8 flex items-center gap-3 font-mono text-sm tracking-widest text-orange-200/90">
            <span className="font-semibold tracking-[0.35em] text-orange-300">TANKER LINE</span>
            <span className="text-emerald-100/40">·</span>
            <span>github.com/knoxy4/tanker-line</span>
          </div>
        ) : (
        <div className="mt-8 flex flex-wrap gap-3">
          <a href={ARCADE} className="rounded-xl bg-orange-500 px-5 py-3 font-semibold text-black shadow-lg shadow-orange-500/20 hover:bg-orange-400">
            Play the arcade
          </a>
          <a href={CAPTURE} className="rounded-xl border border-orange-400/40 bg-orange-500/10 px-5 py-3 font-semibold text-orange-200 hover:bg-orange-500/20">
            Play capture
          </a>
          <a href="#sandbox" className="rounded-xl border border-white/15 bg-white/5 px-5 py-3 font-semibold hover:bg-white/10">
            Try the sandbox
          </a>
          <a href={REPO} className="rounded-xl border border-white/15 bg-white/5 px-5 py-3 font-semibold hover:bg-white/10">
            View on GitHub
          </a>
        </div>
        )}
      </div>
      <div className={`absolute bottom-6 right-6 ${social ? 'hidden' : ''} rounded-md bg-black/60 px-3 py-1.5 font-mono text-[11px] tracking-widest text-emerald-100/80 backdrop-blur md:right-12`}>
        LIVE SIM · {status}
      </div>
    </header>
  );
}

function Section({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-6 py-20 md:px-12">
      <div className="mb-2 font-mono text-xs tracking-[0.3em] text-orange-300/80">{kicker.toUpperCase()}</div>
      <h2 className="mb-6 text-3xl font-bold tracking-tight md:text-4xl">{title}</h2>
      {children}
    </section>
  );
}

const STEPS: { icon: string; title: string; body: string }[] = [
  { icon: 'fx/ember-streak.png', title: 'A fire starts upwind', body: 'It spreads cell by cell. Grass races and burns out. Timber crawls and burns long. Uphill runs fast.' },
  { icon: 'aircraft/tanker.png', title: 'You fly out and drop', body: 'Retardant goes ahead of the fire to pre-treat fuel, and it lasts. It is not a bullet you shoot at flames.' },
  { icon: 'markers/base.png', title: 'Every load is a round trip', body: 'Payload is finite and the base is far away. Each drop is a bet on where the fire will be, not where it is.' },
  { icon: 'markers/wind-arrow.png', title: 'The wind shifts', body: 'You get fifteen seconds of warning. Did you pinch the flank it was running at, or the one it is about to turn to?' },
  { icon: 'markers/town.png', title: 'Save the town', body: 'Contained: twenty seconds with no new ignitions. Lost: a quarter of the town has burned.' },
];

function Loop() {
  return (
    <Section id="loop" kicker="The loop" title="Scarce payload versus a moving threat">
      <div className="grid gap-4 md:grid-cols-5">
        {STEPS.map((s, i) => (
          <div key={s.title} className="relative rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="absolute right-4 top-4 font-mono text-xs text-emerald-100/30">0{i + 1}</div>
            <img src={asset(s.icon)} alt="" className="mb-4 h-14 w-14 object-contain" />
            <h3 className="mb-2 font-semibold">{s.title}</h3>
            <p className="text-sm leading-relaxed text-emerald-100/65">{s.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Callout color="from-rose-500/15" title="Fly slow: thick line">
          Short and heavy. It holds in timber. You're near stall and your turns get wide.
        </Callout>
        <Callout color="from-amber-400/15" title="Fly fast: thin line">
          Long and light. It only holds in grass. Coverage is flow divided by ground speed.
        </Callout>
      </div>
    </Section>
  );
}

function Callout({ color, title, children }: { color: string; title: string; children: ReactNode }) {
  return (
    <div className={`rounded-2xl border border-white/10 bg-gradient-to-br ${color} to-transparent p-5`}>
      <div className="mb-1 font-mono text-sm font-semibold tracking-wider">{title}</div>
      <div className="text-sm text-emerald-100/70">{children}</div>
    </div>
  );
}

function Model() {
  return (
    <Section id="model" kicker="Under the hood" title="A deterministic fire you can learn">
      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-4 text-emerald-100/75">
          <p>
            The map is a 320 × 180 grid of cells. Ten times a second, every burning cell tries to ignite its eight
            neighbours:
          </p>
          <pre className="overflow-x-auto rounded-xl border border-white/10 bg-black/50 p-4 font-mono text-[13px] leading-relaxed text-orange-100">
{`p = base(fuel)
  × wind(direction, speed)
  × slope(uphill)
  × (1 − block(retardant, fuel))`}
          </pre>
          <p>
            Same seed, same fire, every time. A seeded RNG, a fixed timestep and no wall clock mean runs are replayable,
            tests are exact, and a bot can play a hundred seeds to tune the numbers.
          </p>
          <p>Thin retardant stops grass and fails in timber. Retardant is drawn as a hatch, not a tint, so it never reads as fire.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 self-start">
          {[
            ['Grass', 'bg-[#b8b062]', 'races, burns out in seconds'],
            ['Brush', 'bg-[#768846]', 'the middle ground'],
            ['Timber', 'bg-[#305838]', 'crawls, burns long'],
            ['Retardant', 'bg-[repeating-linear-gradient(45deg,#e44084_0_3px,#3a2a30_3px_8px)]', 'pre-treats fuel ahead of the fire'],
            ['Fire head', 'bg-gradient-to-r from-yellow-200 to-orange-500', 'fresh ignitions glow hottest'],
            ['Burned', 'bg-[#1e1a18]', 'nothing left to burn'],
          ].map(([name, sw, note]) => (
            <div key={name} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className={`h-9 w-9 shrink-0 rounded-md ${sw}`} />
              <div>
                <div className="text-sm font-semibold">{name}</div>
                <div className="text-xs text-emerald-100/55">{note}</div>
              </div>
            </div>
          ))}
          <div className="col-span-2 mt-2 flex flex-wrap gap-2 font-mono text-[11px]">
            {['React 19', 'TypeScript', 'PixiJS v8', 'Zustand 5', 'Tailwind v4', 'Vite', 'Vitest'].map((t) => (
              <span key={t} className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-emerald-100/70">{t}</span>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}

const ROADMAP: [boolean, string, string][] = [
  [true, 'Scaffold', 'Pixi v8 + React 19 + a lint wall around the pure sim core'],
  [true, 'Fire core', 'Seeded, headless cellular fire with wind, slope and retardant, under test'],
  [false, 'Mouse-tanker test', 'Grid renderer and drag-to-drop. The play-test gate: is it fun?'],
  [false, 'Aircraft', 'Arcade fixed-wing flight, drops, reloads, a bot and replays'],
  [false, 'Run arc', 'Title, score screen, capped embers and smoke'],
];

function Roadmap() {
  return (
    <Section id="roadmap" kicker="Roadmap" title="Milestone 1">
      <ol className="relative space-y-3 border-l border-white/10 pl-6">
        {ROADMAP.map(([done, name, body]) => (
          <li key={name} className="relative">
            <span className={`absolute -left-[31px] top-1.5 h-3 w-3 rounded-full ${done ? 'bg-emerald-400' : 'border border-white/30 bg-[#0b0f0c]'}`} />
            <span className={`font-semibold ${done ? '' : 'text-emerald-100/70'}`}>{name}</span>
            <span className="ml-2 text-sm text-emerald-100/55">{body}</span>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-wrap gap-3 text-sm">
        <a href={`${REPO}/blob/main/docs/BUILD_PLAN.md`} className="rounded-lg border border-white/15 px-4 py-2 hover:bg-white/5">Build plan</a>
        <a href={`${REPO}/blob/main/docs/PARKED.md`} className="rounded-lg border border-white/15 px-4 py-2 hover:bg-white/5">Parked ideas</a>
        <a href={PLAY} className="rounded-lg border border-white/15 px-4 py-2 hover:bg-white/5">Current build (scaffold)</a>
      </div>
    </Section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/10 px-6 py-10 text-center text-xs text-emerald-100/45 md:px-12">
      <p>A work of fiction. Not affiliated with, endorsed by, or depicting any real fire agency, aircraft manufacturer or airframe.</p>
      <p className="mt-2">
        MIT licensed · <a className="underline hover:text-white" href={REPO}>source on GitHub</a> · KNX &amp; SPC
      </p>
    </footer>
  );
}
