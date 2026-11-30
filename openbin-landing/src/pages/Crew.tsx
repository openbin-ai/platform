import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { PageHero, SectionHeading } from '../components/ui'
import { usePageMeta } from '../lib/usePageMeta'
import { captain, crew, type CrewMember } from '../data/crew'
import { links } from '../site'
import crewParity from '../assets/crew/parity.png'
import crewParityDark from '../assets/crew/parity-dark.png'

const missionSteps: { who: string; what: string }[] = [
  { who: 'BINNY', what: 'triages the sample and hands out the tasking' },
  { who: 'The crew', what: 'investigates, each member with its own tools' },
  { who: 'Parity', what: 're-reads the evidence behind every finding' },
  { who: 'BINNY', what: 'writes the report from what was handed back' },
]

const starterMissions = ['Quick triage', 'Full malware analysis', 'Android', 'Vulnerability hunting', 'Config extraction', 'IOC sweep']

export default function Crew() {
  usePageMeta(
    'Meet the crew — BINNY\'s specialist agents | OpenBin',
    'BINNY is a captain with a crew of six specialist agents: Siggy, Twine, Trace, Hex, Dex and Parity. Each has one job and only the tools that job needs.',
    '/crew',
  )
  return (
    <>
      <PageHero
        label="Meet the crew · the OpenBin agentic ecosystem"
        title="A captain, and a crew of specialists."
        intro="Six specialist agents, each with one job and only the tools that job needs. BINNY hands out the work, the crew reports back, and Parity re-reads the evidence before anything reaches the report."
      />

      <section className="mx-auto max-w-6xl px-6 pb-6">
        <div
          className="relative overflow-hidden rounded-xl border border-amber-500/40 bg-zinc-950/85"
          style={{ backgroundImage: `radial-gradient(60% 120% at 0% 50%, ${captain.accent}1f, transparent)` }}
        >
          <div className="flex flex-col items-center gap-6 p-8 text-center sm:flex-row sm:gap-10 sm:p-10 sm:text-left">
            <img src={captain.avatar} alt="" className="h-44 w-44 shrink-0 object-contain drop-shadow-[0_10px_40px_rgba(232,232,232,0.25)]" />
            <div className="min-w-0">
              <p className="font-mono text-xs uppercase tracking-[0.25em] text-amber-400/90">{captain.role}</p>
              <h2 className="mt-1 text-5xl font-semibold tracking-tight text-zinc-50">{captain.name}</h2>
              <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-200">{captain.bio}</p>
              <Link to="/binny" className="mt-5 inline-flex items-center gap-2 font-medium text-amber-400 underline-offset-4 hover:underline">
                More about BINNY <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {crew.map((m) => <CrewCard key={m.name} m={m} />)}
        </ul>
        <p className="mt-5 text-sm leading-relaxed text-zinc-400">
          On top of its own tools, every member except Parity can record findings, mark objectives,
          highlight functions, suggest renames, use the shared notebook and ask you a question.
          Parity verifies. It cannot record a finding of its own.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <SectionHeading label="A mission" title="How a run moves through the crew." />
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {missionSteps.map((s, i) => (
            <li key={i} className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-6">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 font-mono text-sm font-bold text-black">{i + 1}</span>
              <h3 className="mt-4 text-lg font-semibold text-zinc-50">{s.who}</h3>
              <p className="mt-1 text-base leading-relaxed text-zinc-300">{s.what}.</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <SectionHeading
          label="Missions"
          title="Arrange the crew your way."
          intro="Save your own missions, give any member your own tasking, and place checkpoints where you want to step in. Every finding still needs evidence behind it, whoever found it."
        />
        <p className="mb-3 font-mono text-xs uppercase tracking-[0.2em] text-zinc-500">Starter missions</p>
        <ul className="flex flex-wrap gap-2">
          {starterMissions.map((m) => (
            <li key={m} className="rounded-md border border-zinc-800 bg-zinc-950/80 px-3 py-1.5 text-sm text-zinc-200">{m}</li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap gap-3 text-sm">
          <Link to="/binny#install" className="rounded-md bg-amber-400 px-5 py-2.5 font-semibold text-black transition hover:bg-amber-300">
            Install BINNY
          </Link>
          <a href={`${links.docs}/binny`} className="rounded-md border border-zinc-700 bg-zinc-900/60 px-5 py-2.5 text-zinc-200 transition hover:bg-zinc-800/60">
            BINNY docs
          </a>
        </div>
      </section>
    </>
  )
}

// Portrait on a panel washed in the member's own accent, so the card is
// recognisable by colour before the name is read; the tool list underneath
// is the literal allow-list from the agent.
function CrewCard({ m }: { m: CrewMember }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/85 transition hover:border-zinc-600">
      <div
        className="flex h-48 items-center justify-center border-b border-zinc-800"
        style={{ backgroundImage: `radial-gradient(70% 90% at 50% 100%, ${m.accent}40, transparent), linear-gradient(${m.accent}0d, ${m.accent}0d)` }}
      >
        <img src={m.avatar} alt="" loading="lazy" className="h-36 w-36 object-contain" />
      </div>
      <div className="flex flex-1 flex-col p-6">
        <p className="font-mono text-xs uppercase tracking-[0.18em]" style={{ color: m.accent }}>{m.role}</p>
        <h2 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-50">{m.name}</h2>
        <p className="mt-3 flex-1 text-base leading-relaxed text-zinc-300">{m.bio}</p>
        {m.name === 'Parity' && (
          <p className="mt-4 flex items-center gap-3 text-xs text-zinc-400">
            <img src={crewParity} alt="" loading="lazy" className="h-7 w-7" />
            <span>lit: confirmed</span>
            <img src={crewParityDark} alt="" loading="lazy" className="h-7 w-7" />
            <span>dark: rejected</span>
          </p>
        )}
        <div className="mt-5 border-t border-zinc-800 pt-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Tools · {m.tools.length}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {m.tools.map((t) => (
              <li key={t} className="rounded border border-zinc-800 bg-black/50 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">{t}</li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  )
}
