import { Link } from 'react-router-dom'
import { Star, BookOpen, ArrowRight, ImagePlus, Save, Tags, Share2, Rss, Boxes } from 'lucide-react'
import { links } from '../site'
import DecryptedText from '../components/DecryptedText'
import { TabbedShowcase } from '../components/TabbedShowcase'
import { YouTubeFacade } from '../components/YouTubeFacade'
import { LiveStats } from '../components/LiveStats'
import { SupportedByAws } from '../components/SupportedByAws'
import { CrewAvatar } from '../components/CrewAvatar'
import { SectionHeading, primaryButton, secondaryButton } from '../components/ui'
import { PAGES } from '../lib/pages'
import { usePageMeta } from '../lib/usePageMeta'
import { lineup } from '../data/crew'
import { coreTeam } from '../data/people'
import { BINNY_DESKTOP_VIDEO } from './Binny'
import logoLight from '../assets/logo-light.png'
import iconLight from '../assets/icon-light.png'
import openapkIcon from '../assets/openapk-icon.png'

export default function Home() {
  // Title and description match index.html: the "AI decompiler" keywords
  // stay there for SEO, see the note in Hero.
  usePageMeta(PAGES.home)
  return (
    <>
      <Hero />
      <GetStarted />
      <BinnyTeaser />
      <BlogTeaser />
      <CrewStrip />
      <Platforms />
      <Inputs />
      <TabbedShowcase />
      <WhatYouCanDo />
      <WhyOpenBin />
      <BuiltByCommunity />
      <SupportedByAws />
      <CTA />
    </>
  )
}

function Hero() {
  return (
    <section className="mx-auto flex max-w-6xl flex-col items-center px-6 pt-12 pb-20 text-center sm:pt-20">
      <img
        src={logoLight}
        alt="OpenBin.ai - The Open Binary Project"
        className="mb-8 h-40 w-auto drop-shadow-[0_8px_40px_rgba(251,191,36,0.35)] sm:mb-10 sm:h-72"
      />
      {/* Visible "official name" line — needs to be real text, not just
          alt/JSON-LD, for the phrase "The Open Binary Project" to actually
          rank when someone Googles it. Small, brand-toned, sits above the
          marketing headline. */}
      <p className="mb-4 font-mono text-xs uppercase tracking-[0.3em] text-amber-400/90 sm:text-sm">
        The Open Binary Project
      </p>
      {/* Post-launch positioning: collaboration leads, decompilation is the
          supporting cast. The "AI decompiler" keywords stay in index.html's
          title/meta/JSON-LD for SEO — do not "fix" the mismatch. */}
      <h1 className="max-w-5xl text-5xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-7xl">
        <DecryptedText
          text="Decompile. Analyze. Publish."
          animateOn="view"
          sequential
          revealDirection="start"
          speed={45}
          className="text-zinc-50"
          encryptedClassName="text-amber-400/70"
        />
      </h1>
      <p className="mt-7 max-w-3xl text-xl leading-relaxed text-zinc-100 sm:text-2xl">
        <span className="text-amber-400">Decompile</span> and{' '}
        <span className="text-amber-400">analyze</span> native binaries, Android
        APKs, and malicious npm, PyPI, PowerShell &amp; shell packages with
        an agent that reads the code with you, then{' '}
        <span className="text-amber-400">publish</span> your findings, fork
        other researchers' projects, and build on each other's work.
      </p>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
        Free and open source (AGPL). Cloud-based, so your work is accessible from
        anywhere and shareable with your team. Bring your own LLM key - you only
        ever pay your own AI provider.
      </p>
      {/* One primary action and one secondary. The old row had four equal
          buttons in two colours; a reader could not tell which one was the
          door. Community and OpenAPK keep their links as plain text below. */}
      <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row">
        <a
          href="https://app.openbin.ai"
          className="rounded-md bg-amber-400 px-6 py-3 text-base font-semibold text-black shadow-[0_6px_30px_rgba(251,191,36,0.45)] transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          Open the app
        </a>
        <a
          href="#install"
          className="rounded-md border border-amber-500/40 bg-zinc-900/60 px-6 py-3 text-base text-zinc-100 backdrop-blur transition hover:bg-zinc-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          Install the CLI
        </a>
      </div>
      <LiveStats />
      <p className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-base">
        <a href="https://app.openbin.ai/docs" className="inline-flex items-center gap-2 font-medium text-amber-400 underline-offset-4 hover:underline">
          <BookOpen aria-hidden className="h-4 w-4" />
          New here? Read the docs
        </a>
        <a href="https://app.openbin.ai/community" className="inline-flex items-center gap-2 text-zinc-200 underline-offset-4 hover:text-amber-300 hover:underline">
          <Star aria-hidden className="h-4 w-4" />
          Browse community reports
        </a>
      </p>
      <p className="mt-10 font-mono text-sm uppercase tracking-[0.15em] text-zinc-300">
        Free &amp; open source (AGPL v3) · Bring your own model key · Runs in your browser
      </p>
    </section>
  )
}

/**
 * Three commands from nothing to a project URL. Decompiling runs on the
 * reader's machine (cloud Ghidra/JADX is off, see GhidraSunsetMessage.java),
 * so the install block is the real front door and gets its own section
 * instead of hanging under the hero buttons.
 */
function GetStarted() {
  const steps: { title: string; body: string; cmd: string; alt?: string }[] = [
    { title: 'Install the CLI', body: 'macOS and Linux. Windows uses PowerShell.', cmd: 'curl -fsSL https://openbin.ai/install.sh | sh', alt: 'irm https://openbin.ai/install.ps1 | iex' },
    { title: 'Sign in once', body: 'Opens your browser. The same account works on OpenBin and OpenAPK.', cmd: 'openbin login' },
    { title: 'Decompile a file', body: 'Ghidra for native binaries, JADX for APKs, both in a local Docker container. It prints a project URL when it is done.', cmd: 'openbin decompile ./sample.elf', alt: 'openbin apk ./app.apk' },
  ]
  return (
    <section id="install" className="mx-auto max-w-6xl scroll-mt-20 px-6 pt-4 pb-20">
      <SectionHeading
        label="Get started"
        title="Three commands to your first project."
        intro="Your file is decompiled on your own machine and only the decompiled result is uploaded. Docker Desktop (WSL 2 on Windows) must be installed and running."
      />
      <ol className="grid gap-4 lg:grid-cols-3">
        {steps.map((st, i) => (
          <li key={st.title} className="flex min-w-0 flex-col rounded-lg border border-zinc-800 bg-zinc-950/80 p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400 font-mono text-sm font-bold text-black">{i + 1}</span>
              <h3 className="text-lg font-semibold text-zinc-50">{st.title}</h3>
            </div>
            <p className="mt-3 flex-1 text-sm leading-relaxed text-zinc-300">{st.body}</p>
            <code className="mt-4 block overflow-x-auto whitespace-nowrap rounded-md border border-zinc-800 bg-black/60 px-3 py-2 font-mono text-[13px] text-emerald-300">
              <span className="select-none text-zinc-600">$ </span>{st.cmd}
            </code>
            {st.alt && (
              <code className="mt-2 block overflow-x-auto whitespace-nowrap rounded-md border border-zinc-800 bg-black/60 px-3 py-2 font-mono text-[13px] text-zinc-300">
                <span className="select-none text-zinc-600">{st.alt.startsWith('irm') ? 'PS> ' : '$ '}</span>{st.alt}
              </code>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-5 text-sm text-zinc-400">
        Cloud decompile is paused: AWS compute outpaced what a free project can carry, so the CLI does that part locally.
        Full install notes, flags and troubleshooting are in the{' '}
        <a href="https://app.openbin.ai/docs/cli/install" className="text-amber-400 underline-offset-4 hover:underline">CLI docs</a>.
        Want to sponsor cloud decompile for the community?{' '}
        <Link to="/contact" className="text-amber-400 underline-offset-4 hover:underline">Get in touch</Link>.
      </p>
    </section>
  )
}

// BINNY in one screen: what it is and the 1-minute run. The modes, the
// desktop app and the install commands live on /binny.
function BinnyTeaser() {
  return (
    <section id="binny" className="mx-auto max-w-6xl scroll-mt-20 px-6 pt-8 pb-20">
      <div className="rounded-lg border border-amber-500/40 bg-zinc-950/85 p-7 sm:p-10">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-14">
          <div className="min-w-0">
            <p className="mb-3 font-mono text-xs uppercase tracking-[0.3em] text-amber-400/90">BINNY · open source · now with a desktop app</p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-4xl">
              An agent harness for reverse engineering. You pick the model.
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-zinc-200">
              BINNY brings the tools, the playbooks, a sealed sandbox and the report format.
              You plug in Claude, GPT, Gemini, a local model, or whatever you already pay for.
            </p>
            <Link to="/binny" className="mt-6 inline-flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-200 transition hover:bg-amber-500/20">
              Meet BINNY <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          </div>
          <div className="min-w-0">
            <YouTubeFacade id={BINNY_DESKTOP_VIDEO} title="BINNY Desktop: one full run in a minute" />
          </div>
        </div>
      </div>
    </section>
  )
}

// The blog relaunch (Dec 2026): rebuilt from user feedback. Links go to the
// app, where the blog lives; posts are shared by OpenBin and OpenAPK.
const BLOG_FEATURES = [
  { icon: ImagePlus, title: 'Screenshots in one paste', body: 'Paste or drop disassembly and graph captures straight into the editor. They upload as you write.' },
  { icon: Save, title: 'Drafts that never get lost', body: 'Drafts autosave. Published posts only change when you press Update, so a half-finished edit never goes live.' },
  { icon: Boxes, title: 'Live project embeds', body: 'Paste a public project or report link on its own line and it becomes a live card. A SHA-256 gets VirusTotal and MalwareBazaar lookups.' },
  { icon: Tags, title: 'Tags, search and top posts', body: 'Full-text search, tags, a Top tab and a Following tab. Your followers get notified when you publish.' },
  { icon: Share2, title: 'Link previews that work', body: 'Title, summary and cover image on X, LinkedIn, Slack and Discord. Tables, code highlighting and a table of contents built in.' },
  { icon: Rss, title: 'RSS and the Community feed', body: 'Site-wide and per-author RSS. Posts show up next to published reports in the Community feed.' },
]

function BlogTeaser() {
  return (
    <section id="blog" className="mx-auto max-w-6xl scroll-mt-20 px-6 pt-8 pb-20">
      <SectionHeading
        label="New · the research blog"
        title="Write up your research where the research lives."
        intro="You told us the blog was painful. We rebuilt it around how reverse engineers actually write."
      />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {BLOG_FEATURES.map((f) => (
          <li key={f.title} className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-5">
            <f.icon aria-hidden className="h-5 w-5 text-amber-400" />
            <h3 className="mt-3 text-base font-semibold text-zinc-50">{f.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{f.body}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <a href={links.blogNew} className={primaryButton}>Write a post</a>
        <a href={links.blog} className={secondaryButton}>Read the blog</a>
      </div>
    </section>
  )
}

// The whole lineup in one row; the cards with bios and tools are on /crew.
function CrewStrip() {
  return (
    <section id="crew" className="mx-auto max-w-6xl scroll-mt-20 px-6 pt-8 pb-20">
      <SectionHeading
        label="Meet the crew"
        title="BINNY is a captain, with a crew of specialists."
        intro="Six specialist agents, each with one job and only the tools that job needs."
      />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {lineup.map((m) => (
          <li key={m.name}>
            <Link
              to="/crew"
              className="flex h-full flex-col items-center rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 py-5 text-center transition hover:border-amber-500/50"
            >
              <CrewAvatar src={m.avatar} accent={m.accent} className="h-20 w-20" />
              <span className="mt-3 text-lg font-semibold text-zinc-50">{m.name}</span>
              <span className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em]" style={{ color: m.accent }}>{m.role}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/crew" className="mt-6 inline-flex items-center gap-2 text-base font-medium text-amber-400 underline-offset-4 hover:underline">
        See what each one does <ArrowRight aria-hidden className="h-4 w-4" />
      </Link>
    </section>
  )
}

// Two live products behind one account. They get equal weight on purpose:
// neither is the "real" one, the reader picks by what they are holding.
function Platforms() {
  return (
    <section id="platforms" className="mx-auto max-w-6xl px-6 pt-8 pb-20">
      <SectionHeading
        label="Two apps, one account"
        title="Pick the app for what you are holding."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <PlatformBlock
          href="https://app.openbin.ai"
          icon={iconLight}
          name="OpenBin"
          summary="Native binaries: ELF, PE and Mach-O. The CLI runs Ghidra on your machine and uploads the decompiled tree. The workspace adds hotspots, call chains, string and import analysis, and pseudo-C with citations."
          linkLabel="app.openbin.ai"
        />
        <PlatformBlock
          href="https://openapk.ai"
          icon={openapkIcon}
          name="OpenAPK"
          summary="Android APKs. JADX decompile, IDE-style navigation, crypto routine reconstruction, network call-site harvesting, and a report builder with malware-analysis and vuln-research templates."
          linkLabel="openapk.ai"
        />
      </div>
    </section>
  )
}

function PlatformBlock({ href, icon, name, summary, linkLabel }: { href: string; icon: string; name: string; summary: string; linkLabel: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex h-full flex-col rounded-lg border border-zinc-800 bg-zinc-950/80 p-7 transition hover:border-amber-500/50 sm:p-8"
    >
      <div className="flex items-center gap-4">
        <img src={icon} alt="" className="h-10 w-10" />
        <h3 className="text-2xl font-semibold text-zinc-50">
          {name}<span className="text-amber-400">.ai</span>
        </h3>
      </div>
      <p className="mt-5 flex-1 text-base leading-relaxed text-zinc-200">{summary}</p>
      <span className="mt-6 font-mono text-sm text-amber-400 group-hover:underline group-hover:underline-offset-4">
        {linkLabel}
      </span>
    </a>
  )
}

// What you can drop in. Doubles as SEO surface: these are the formats people
// search for ("decompile apk", "npm malware", "powershell analysis", ...).
const inputs: { kind: string; formats: string; engine: string }[] = [
  { kind: 'Native binaries', formats: 'ELF · PE · Mach-O', engine: 'Ghidra decompile and disassembly, run locally by the CLI' },
  { kind: 'Android APKs', formats: '.apk · .dex · .so', engine: 'JADX decompile on OpenAPK; bundled .so files go through Ghidra' },
  { kind: 'npm packages', formats: '.tgz · .js · .ts', engine: 'Supply-chain malware review' },
  { kind: 'PyPI packages', formats: '.whl · sdist · .py', engine: 'Package and script analysis' },
  { kind: 'PowerShell', formats: '.ps1 · .psm1', engine: 'Static behaviour and IOC detection' },
  { kind: 'Shell scripts', formats: '.sh · .bash · .zsh', engine: 'Static behaviour and IOC detection' },
]

// A table, not an icon grid: the reader is scanning for their file type, and
// a column of formats scans faster than six tiles with the same glyph.
function Inputs() {
  return (
    <section className="mx-auto max-w-6xl px-6 pt-8 pb-20">
      <SectionHeading
        label="Inputs"
        title="What you can drop in."
        intro="Binaries, mobile apps, and the package formats supply-chain malware ships in."
      />
      {/* Phones get a stacked list; the three-column table only earns its
          width from sm upward. */}
      <dl className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-950/80 sm:hidden">
        {inputs.map(({ kind, formats, engine }) => (
          <div key={kind} className="px-5 py-4">
            <dt className="font-semibold text-zinc-50">{kind}</dt>
            <dd className="mt-1 font-mono text-sm text-amber-300">{formats}</dd>
            <dd className="mt-1 text-sm text-zinc-300">{engine}</dd>
          </div>
        ))}
      </dl>
      <div className="hidden rounded-lg border border-zinc-800 bg-zinc-950/80 sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-800 font-mono text-xs uppercase tracking-[0.15em] text-zinc-400">
              <th scope="col" className="px-5 py-3 font-medium">Input</th>
              <th scope="col" className="px-5 py-3 font-medium">Formats</th>
              <th scope="col" className="px-5 py-3 font-medium">What runs</th>
            </tr>
          </thead>
          <tbody>
            {inputs.map(({ kind, formats, engine }) => (
              <tr key={kind} className="border-b border-zinc-800/70 last:border-b-0">
                <th scope="row" className="px-5 py-4 font-semibold text-zinc-50">{kind}</th>
                <td className="px-5 py-4 font-mono text-amber-300">{formats}</td>
                <td className="px-5 py-4 text-zinc-300">{engine}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// The product map. Each row names a thing a researcher can do and links to
// the docs page that shows how; the point is that nobody leaves this page
// still wondering what the app contains. Rows, not icon tiles: the text is
// the content.
const capabilities: { title: string; body: string; href: string }[] = [
  { title: 'Read decompiled code like an IDE', body: 'Function list, pseudo-C with disassembly side by side, click-to-jump, cross-highlighting between the two panes, strings, imports and data.', href: 'https://app.openbin.ai/docs/workspace/navigating-code' },
  { title: 'Walk the call graph', body: 'Callers and callees from any function, with hotspots surfaced from the analysis.', href: 'https://app.openbin.ai/docs/workspace/call-graph-and-hotspots' },
  { title: 'Ask BINNY light in the browser', body: 'The in-app agent reads the functions it needs, cites addresses, and on request pins highlights, writes report sections and saves scripts.', href: 'https://app.openbin.ai/docs/binny/light' },
  { title: 'Pin highlights and capture evidence', body: 'Mark the lines that matter, grab a region of the screen, annotate it, and keep it in the project gallery.', href: 'https://app.openbin.ai/docs/workspace/highlights' },
  { title: 'Write the report where the code is', body: 'Markdown editor with malware-analysis and vuln-research templates, screenshots inline, export to Markdown or PDF.', href: 'https://app.openbin.ai/docs/reports' },
  { title: 'Publish and fork', body: 'Make a project public, let others fork it and build on your work, upvote and discuss reports, follow the researchers you learn from.', href: 'https://app.openbin.ai/docs/community' },
  { title: 'Work as a team', body: 'Share a project with roles, keep a project overview, chat on the project, message researchers directly.', href: 'https://app.openbin.ai/docs/collaborate' },
  { title: 'Play the weekly CTF', body: 'One crackme a week. First correct flag is Researcher of the Week. Leaderboards by week, season and all time.', href: 'https://app.openbin.ai/docs/community/ctf' },
]

function WhatYouCanDo() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-6 pt-8 pb-20">
      <SectionHeading
        label="What you can do"
        title="Everything in the workspace, and where to read about it."
        intro="Each item links to the docs page that walks through it click by click."
      />
      <ul className="grid gap-x-10 gap-y-2 sm:grid-cols-2">
        {capabilities.map((c) => (
          <li key={c.title} className="border-t border-zinc-800">
            <a href={c.href} className="group block py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
              <h3 className="text-lg font-semibold text-zinc-50 group-hover:text-amber-200">{c.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{c.body}</p>
              <span className="mt-2 inline-block font-mono text-xs text-amber-400 underline-offset-4 group-hover:underline">Read the docs</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Three claims, written as prose rather than three matching cards: the
// points are different sizes and the reader should feel that.
function WhyOpenBin() {
  return (
    <section id="why" className="mx-auto max-w-6xl px-6 pt-8 pb-24">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
        <div>
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.3em] text-amber-400/90">Why OpenBin</p>
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-4xl">
            Reverse engineering has never had a shared workspace.
          </h2>
        </div>
        <div className="space-y-6 text-lg leading-relaxed text-zinc-200">
          <p>
            Most of this work ends up in private notes and threads that are hard
            to find a year later. On OpenBin you publish a report, someone else
            forks the project and extends it, and the record of how a sample
            works grows in public with the researchers' names on it.
          </p>
          <p>
            The agent reads decompiled code the way you do: by file, by symbol,
            by package. It can jump to a definition, find usages, and cite the
            line it is talking about, instead of guessing from a pasted snippet.
          </p>
          <p>
            The whole platform is AGPL on GitHub and free for researchers. You
            bring your own model key, stored encrypted, and the only AI bill is
            the one your provider sends you. In the terminal, BINNY also runs
            on local models.
          </p>
        </div>
      </div>
    </section>
  )
}

// The people line. Names only; the full credits are on /about.
function BuiltByCommunity() {
  return (
    <section className="mx-auto max-w-5xl px-6 pb-24">
      <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 px-7 py-8 text-center sm:px-10">
        <p className="mb-3 font-mono text-xs uppercase tracking-[0.3em] text-amber-400/90">Built in the open</p>
        <h2 className="text-2xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-3xl">
          Built with its community.
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-300">
          OpenBin is kept going by volunteers like {coreTeam.map((p) => p.name).join(', ')}, a CTF team,
          and the researchers who report bugs and publish their work.
        </p>
        <Link to="/about" className="mt-5 inline-flex items-center gap-2 text-base font-medium text-amber-400 underline-offset-4 hover:underline">
          Meet the people behind it <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      </div>
    </section>
  )
}

function CTA() {
  return (
    <section className="mx-auto max-w-3xl px-6 pb-24 text-center">
      <h2 className="text-3xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-4xl">
        Decompile a sample and see what you find.
      </h2>
      <p className="mt-5 text-lg leading-relaxed text-zinc-200">
        Sign in, add your LLM provider key, and drop in a binary or an APK. When
        you have worked it out, publish the report so the next person starts
        from your notes instead of from zero.
      </p>
      <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
        <a
          href="https://app.openbin.ai"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md bg-amber-400 px-6 py-3 text-base font-semibold text-black shadow-[0_6px_30px_rgba(251,191,36,0.45)] transition hover:bg-amber-300"
        >
          Open app.openbin.ai
        </a>
        <a
          href="https://discord.gg/qTu9NFFnjs"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md border border-zinc-700 bg-zinc-900/60 px-6 py-3 text-base text-zinc-100 hover:bg-zinc-800/60"
        >
          Join the Discord
        </a>
      </div>
    </section>
  )
}
