import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { YouTubeFacade } from '../components/YouTubeFacade'
import { CrewAvatar } from '../components/CrewAvatar'
import { PageHero, SectionHeading } from '../components/ui'
import { usePageMeta } from '../lib/usePageMeta'
import { lineup } from '../data/crew'
import { links } from '../site'

// The 1-minute sped-up BINNY Desktop run, so the reader sees what "harness"
// means before they install anything.
export const BINNY_DESKTOP_VIDEO = 'LLPmMtYGS6s'

const harness: { title: string; body: string }[] = [
  { title: 'Tools', body: 'Decompiled functions, strings, imports, a sealed sandbox and local Ghidra.' },
  { title: 'Playbooks', body: 'A triage, investigate, draft loop, so a run has a shape instead of a chat.' },
  { title: 'Budgets and checkpoints', body: 'A run stops where you told it to, and sessions resume where they stopped.' },
  { title: 'The report format', body: 'The draft lands on the project report for you to review.' },
]

const modes: { name: string; body: string }[] = [
  { name: 'Autonomous', body: 'Runs through to a finished draft.' },
  { name: 'Supervised', body: 'Pauses at phase boundaries so you can steer.' },
  { name: 'Collaborative', body: 'Interviews you before the write-up.' },
]

const models = ['Claude', 'GPT', 'DeepSeek', 'Qwen', 'Kimi', 'Gemini', 'Bedrock', 'Ollama', 'LM Studio']

export default function Binny() {
  usePageMeta(
    'BINNY — open source AI agent for reverse engineering | OpenBin',
    'BINNY is an open source agent harness for reverse engineering: tools, playbooks, a sealed sandbox and local Ghidra. Bring Claude, GPT, Gemini or a local model. Terminal and desktop app for macOS, Linux and Windows.',
    '/binny',
  )
  return (
    <>
      <PageHero
        label="BINNY · open source · now with a desktop app"
        title="An agent harness for reverse engineering. You pick the model."
        intro="BINNY is the harness, not the model. It brings the tools, the playbooks, the budgets and the report format, and you plug in the model you already use."
      >
        <div className="mt-8 flex flex-wrap gap-3 text-sm">
          <a href="#install" className="rounded-md bg-amber-400 px-5 py-2.5 font-semibold text-black transition hover:bg-amber-300">
            Install BINNY
          </a>
          <a href={links.binnyRepo} target="_blank" rel="noopener noreferrer" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-5 py-2.5 font-medium text-amber-200 transition hover:bg-amber-500/20">
            Source on GitHub
          </a>
          <a href={`${links.docs}/binny`} className="rounded-md border border-zinc-700 bg-zinc-900/60 px-5 py-2.5 text-zinc-200 transition hover:bg-zinc-800/60">
            BINNY docs
          </a>
        </div>
      </PageHero>

      <section className="mx-auto max-w-5xl px-6 pb-20">
        <YouTubeFacade id={BINNY_DESKTOP_VIDEO} title="BINNY Desktop: one full run in a minute" />
        <p className="mt-3 text-sm text-zinc-400">
          A real run on a real sample, sped up.{' '}
          <a
            href={`https://www.youtube.com/watch?v=${BINNY_DESKTOP_VIDEO}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-amber-400 underline-offset-4 hover:underline"
          >
            Watch on YouTube
          </a>
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <SectionHeading label="The harness" title="What BINNY brings, so the model only has to think." />
        <ul className="grid gap-4 sm:grid-cols-2">
          {harness.map((h) => (
            <li key={h.title} className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-6">
              <h3 className="text-lg font-semibold text-zinc-50">{h.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-zinc-300">{h.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <SectionHeading
          label="Run modes"
          title="Three ways to run it."
          intro="Or skip the loop and question a sample directly."
        />
        <ol className="grid gap-4 lg:grid-cols-3">
          {modes.map((m, i) => (
            <li key={m.name} className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-6">
              <span className="font-mono text-sm text-amber-400">0{i + 1}</span>
              <h3 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-50">{m.name}</h3>
              <p className="mt-2 text-base leading-relaxed text-zinc-300">{m.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionHeading label="Models" title="Bring the one you already use." />
            <ul className="-mt-4 flex flex-wrap gap-2">
              {models.map((m) => (
                <li key={m} className="rounded-md border border-zinc-800 bg-zinc-950/80 px-3 py-1.5 font-mono text-sm text-zinc-200">{m}</li>
              ))}
            </ul>
            <p className="mt-5 text-base leading-relaxed text-zinc-400">
              Hosted providers use your own key. Ollama and LM Studio run a model on your machine.
            </p>
          </div>
          <div>
            <SectionHeading label="BINNY Desktop" title="Not a terminal person?" />
            <p className="-mt-4 text-base leading-relaxed text-zinc-300">
              <code className="font-mono text-zinc-100">binny desktop</code> runs the same engine as
              BINNY Desktop in your browser: an explorer and code pane, a function, strings and imports
              panel for Ghidra projects, findings that jump to the code they are about, highlights,
              artifacts and the report, with one click to push it all to your project.
            </p>
            <a href={`${links.docs}/binny/desktop`} className="mt-4 inline-flex items-center gap-2 text-base font-medium text-amber-400 underline-offset-4 hover:underline">
              BINNY Desktop docs <ArrowRight aria-hidden className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      <section id="install" className="mx-auto max-w-6xl scroll-mt-20 px-6 pb-20">
        <SectionHeading label="Install" title="One command." />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-md border border-zinc-800 bg-black/60 px-4 py-3">
            <div className="mb-1 font-mono text-[11px] uppercase tracking-wide text-amber-400/80">macOS / Linux</div>
            <code className="block overflow-x-auto whitespace-nowrap font-mono text-sm text-zinc-100">
              curl -fsSL https://openbin.ai/install-binny.sh | sh
            </code>
          </div>
          <div className="min-w-0 rounded-md border border-zinc-800 bg-black/60 px-4 py-3">
            <div className="mb-1 font-mono text-[11px] uppercase tracking-wide text-amber-400/80">Windows (PowerShell)</div>
            <code className="block overflow-x-auto whitespace-nowrap font-mono text-sm text-zinc-100">
              irm https://openbin.ai/install-binny.ps1 | iex
            </code>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-zinc-400">
          Then <code className="font-mono text-zinc-300">openbin login &amp;&amp; binny</code>, or{' '}
          <code className="font-mono text-zinc-300">binny desktop</code> for the graphical app. Docker is needed only for local decompile and the sandbox.
          AGPL-3.0, binaries for macOS, Linux and Windows on the{' '}
          <a href={`${links.binnyRepo}/releases`} target="_blank" rel="noopener noreferrer" className="text-amber-400 underline-offset-4 hover:underline">
            releases page
          </a>.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <Link to="/crew" className="group flex flex-col items-center gap-6 rounded-lg border border-zinc-800 bg-zinc-950/80 p-7 transition hover:border-amber-500/50 sm:flex-row sm:p-8">
          <div className="flex shrink-0 -space-x-4">
            {lineup.map((m) => (
              <CrewAvatar key={m.name} src={m.avatar} accent={m.accent} className="h-16 w-16" />
            ))}
          </div>
          <div className="min-w-0 text-center sm:text-left">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">BINNY does not work alone.</h2>
            <p className="mt-1 text-base text-zinc-300">Six specialists, each with one job and only the tools that job needs.</p>
            <span className="mt-3 inline-flex items-center gap-2 font-medium text-amber-400 underline-offset-4 group-hover:underline">
              Meet the crew <ArrowRight aria-hidden className="h-4 w-4" />
            </span>
          </div>
        </Link>
      </section>
    </>
  )
}
