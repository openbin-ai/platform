import { useEffect, useState } from 'react'
import { useAuth } from 'react-oidc-context'
import { Link, useNavigate } from 'react-router-dom'
import { Star, Menu, X } from 'lucide-react'
import HexDrift from '../components/HexDrift'
import { FeatureTour } from '../components/FeatureTour'
import logoUrl from '../assets/logo.png'
import iconUrl from '../assets/icon.png'
import { LiveStats } from '@shared/components/LiveStats'

// Tab-scoped flag set when the user clicks Sign in / Get started from the
// landing. On return from Keycloak we use it to skip past the marketing page
// and drop them straight into /dashboard. Users who arrive at / already
// signed in (e.g. typed the URL) do NOT have the flag, so we leave them on
// the landing with the "Open dashboard" CTA.
const POST_SIGNIN_FLAG = 'openapk:post-signin'

export function Landing() {
  const auth = useAuth()
  const navigate = useNavigate()
  const authed = auth.isAuthenticated
  const [menuOpen, setMenuOpen] = useState(false)

  const startSignin = () => {
    sessionStorage.setItem(POST_SIGNIN_FLAG, '1')
    void auth.signinRedirect()
  }

  useEffect(() => {
    if (authed && sessionStorage.getItem(POST_SIGNIN_FLAG) === '1') {
      sessionStorage.removeItem(POST_SIGNIN_FLAG)
      navigate('/dashboard', { replace: true })
    }
  }, [authed, navigate])

  return (
    <div className="relative min-h-full overflow-hidden bg-black text-zinc-100">
      <div className="pointer-events-none fixed inset-0 z-0 opacity-60">
        <HexDrift
          baseColors={['#3b0a0a', '#3f3f46', '#4c1d95']}
          accentColor="#ef4444"
          outerVignette
          centerVignette
        />
      </div>

      {/* Announcement bar: the rebuilt research blog. Mirrors the openbin.ai
          landing's announce bar; links down to the blog block on this page. */}
      <a
        href="#blog"
        className="relative z-20 block border-b border-purple-500/30 bg-purple-500/10 px-4 py-2 text-center text-sm text-purple-200 backdrop-blur transition hover:bg-purple-500/20"
      >
        <span className="font-semibold text-purple-100">The blog is rebuilt.</span> Image paste, autosaved
        drafts, tags, share previews and RSS. Posts now sit in the community feed.{' '}
        <span className="underline decoration-purple-400/50 underline-offset-2">See what changed</span>
      </a>

      <header className="relative z-30 flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-2">
          <img src={iconUrl} alt="" className="h-8 w-8" />
          <span className="text-sm font-semibold tracking-wide text-zinc-200">OPENAPK<span className="text-red-500">.AI</span></span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {/* Compact Community pill in the top nav — second visual cue for
              the dashboard's headline CTA. Brand-amber to match the family
              accent so it stands out from plain text links. */}
          <Link to="/docs" className="hidden text-zinc-400 hover:text-zinc-200 sm:inline">
            Docs
          </Link>
          <Link to="/blog" className="hidden text-zinc-400 hover:text-zinc-200 sm:inline">
            Blog
          </Link>
          <Link
            to="/community"
            className="hidden items-center gap-1 rounded-md bg-purple-500/15 px-3 py-1 text-purple-200 hover:bg-purple-500/25 hover:text-purple-100 sm:inline-flex"
          >
            <Star aria-hidden className="h-3.5 w-3.5" /> Community
          </Link>
          <a
            href="https://github.com/openbin-ai/platform"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden text-zinc-400 hover:text-zinc-200 sm:inline"
          >
            Source
          </a>
          <a
            href="https://discord.gg/qTu9NFFnjs"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden text-zinc-400 hover:text-zinc-200 sm:inline"
          >
            Discord
          </a>
          {authed ? (
            <Link
              to="/dashboard"
              className="rounded-md border border-purple-500/60 bg-purple-600/20 px-3 py-1.5 text-purple-200 backdrop-blur hover:bg-purple-600/30"
            >
              Open dashboard
            </Link>
          ) : (
            <button
              onClick={startSignin}
              className="rounded-md border border-purple-500/60 bg-purple-600/20 px-3 py-1.5 text-purple-200 backdrop-blur hover:bg-purple-600/30"
            >
              Sign in
            </button>
          )}
          {/* Mobile menu toggle for the links the phone layout hides.
              Plain glyphs — this package doesn't ship an icon library. */}
          <button
            type="button"
            onClick={() => setMenuOpen(open => !open)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            className="rounded-md border border-zinc-800 bg-zinc-900/60 p-2 text-zinc-200 backdrop-blur sm:hidden"
          >
            {menuOpen ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
          </button>
        </div>
        {menuOpen && (
          <nav className="absolute inset-x-0 top-full flex flex-col border-b border-zinc-800 bg-black/95 px-6 pb-4 pt-2 text-sm backdrop-blur sm:hidden">
            <Link to="/docs" onClick={() => setMenuOpen(false)} className="py-2.5 text-zinc-300 hover:text-zinc-100">
              Docs
            </Link>
            <Link to="/blog" onClick={() => setMenuOpen(false)} className="py-2.5 text-zinc-300 hover:text-zinc-100">
              Blog
            </Link>
            <Link to="/community" onClick={() => setMenuOpen(false)} className="inline-flex items-center gap-1.5 py-2.5 text-purple-200 hover:text-purple-100">
              <Star aria-hidden className="h-3.5 w-3.5" /> Community
            </Link>
            <a
              href="https://github.com/openbin-ai/platform"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="py-2.5 text-zinc-300 hover:text-zinc-100"
            >
              Source
            </a>
            <a
              href="https://discord.gg/qTu9NFFnjs"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="py-2.5 text-zinc-300 hover:text-zinc-100"
            >
              Discord
            </a>
          </nav>
        )}
      </header>

      <main className="relative z-10">
        <section className="mx-auto flex max-w-5xl flex-col items-center px-6 pt-12 pb-20 text-center sm:pt-20">
          <img
            src={logoUrl}
            alt="OpenAPK"
            className="mb-8 h-40 w-auto drop-shadow-[0_8px_30px_rgba(239,68,68,0.35)] sm:h-52"
          />
          {/* SEO: brand name in H1 so Google + ChatGPT search see "OpenAPK"
              as the page's primary subject. The marketing line is now a
              continuation rather than the whole heading. */}
          <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-5xl">
            OpenAPK: Android reverse engineering,{' '}
            <span className="text-purple-400">from an agentic perspective</span>.
          </h1>
          <p className="mt-3 font-mono text-xs uppercase tracking-[0.25em] text-amber-400/80 sm:text-sm">
            Part of The Open Binary Project
          </p>
          <p className="mt-5 max-w-2xl text-base text-zinc-300/90 sm:text-lg">
            A free, cloud-based research workspace for security teams and reverse
            engineers. Bring your own LLM key, point the agent at the decompiled
            tree, and put it to work on identifier recovery, string decoding and
            crypto reconstruction.
          </p>
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
            {authed ? (
              <Link
                to="/dashboard"
                className="rounded-md bg-purple-600 px-5 py-2.5 text-sm font-medium text-white shadow-[0_6px_30px_rgba(124,58,237,0.45)] hover:bg-purple-500"
              >
                Open dashboard
              </Link>
            ) : (
              <button
                onClick={startSignin}
                className="rounded-md bg-purple-600 px-5 py-2.5 text-sm font-medium text-white shadow-[0_6px_30px_rgba(124,58,237,0.45)] hover:bg-purple-500"
              >
                Sign in and upload an APK
              </button>
            )}
            <a
              href="#install"
              className="rounded-md border border-purple-500/40 bg-zinc-900/60 px-5 py-2.5 text-sm text-zinc-200 backdrop-blur hover:bg-zinc-800/60"
            >
              Install the CLI
            </a>
          </div>
          <LiveStats />
          <p className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
            <Link to="/docs" className="font-medium text-purple-300 underline-offset-4 hover:underline">
              New here? Read the docs
            </Link>
            <Link to="/community" className="inline-flex items-center gap-1.5 text-zinc-300 underline-offset-4 hover:text-purple-200 hover:underline">
              <Star aria-hidden className="h-3.5 w-3.5" />
              Browse community reports
            </Link>
          </p>
          <p className="mt-6 text-xs text-zinc-500">
            Free &amp; open source (AGPL v3) · Bring your own model key · Anthropic, OpenAI, Gemini, DeepSeek, Qwen, Kimi, Bedrock
          </p>
        </section>

        <section id="install" className="mx-auto max-w-4xl scroll-mt-20 px-6 pb-20">
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            Three commands to your first project.
          </h2>
          <p className="mt-3 max-w-2xl text-base text-zinc-400">
            JADX runs on your machine in a Docker container; the APK and the decompiled tree
            are uploaded as a project. Docker Desktop (WSL 2 on Windows) must be running.
          </p>
          <ol className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { n: 1, t: 'Install the CLI', c: 'curl -fsSL https://openbin.ai/install.sh | sh', alt: 'irm https://openbin.ai/install.ps1 | iex' },
              { n: 2, t: 'Sign in once', c: 'openbin login' },
              { n: 3, t: 'Decompile an APK or XAPK', c: 'openbin apk ./app.apk' },
            ].map((st) => (
              <li key={st.n} className="min-w-0 rounded-lg border border-zinc-800 bg-zinc-950/80 p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-600 font-mono text-xs font-bold text-white">{st.n}</span>
                  <h3 className="text-base font-semibold text-zinc-50">{st.t}</h3>
                </div>
                <code className="mt-3 block overflow-x-auto whitespace-nowrap rounded-md border border-zinc-800 bg-black/60 px-3 py-2 font-mono text-[13px] text-emerald-300">
                  <span className="select-none text-zinc-600">$ </span>{st.c}
                </code>
                {st.alt && (
                  <code className="mt-2 block overflow-x-auto whitespace-nowrap rounded-md border border-zinc-800 bg-black/60 px-3 py-2 font-mono text-[13px] text-zinc-300">
                    <span className="select-none text-zinc-600">PS&gt; </span>{st.alt}
                  </code>
                )}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-zinc-400">
            It prints a project URL when it is done. Apps that ship native libraries get a Native tab where each .so can be decompiled with Ghidra.
            Flags and troubleshooting are in the <Link to="/docs/cli/install" className="text-purple-300 underline-offset-4 hover:underline">CLI docs</Link>.
          </p>
        </section>

        <section id="binny" className="mx-auto max-w-4xl scroll-mt-20 px-6 pb-20">
          <div className="rounded-lg border border-purple-500/40 bg-zinc-950/85 p-6 sm:p-8">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.25em] text-purple-300">BINNY · open source</p>
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
              An agent harness for reverse engineering. You pick the model.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-zinc-200">
              BINNY is the harness, not the model. It opens one of your OpenAPK
              projects, reads the decompiled tree through the same backend this
              site uses, and runs a triage, investigate, draft loop with the
              tools, playbooks, budgets and checkpoints built in. Plug in Claude,
              GPT, DeepSeek, Qwen, Kimi, Gemini, Bedrock, or a local model through
              Ollama or LM Studio. Pause it at phase boundaries, or switch to
              Q&amp;A and ask it to verify a claim. The draft lands on the project
              report for you to review.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 rounded-md border border-zinc-800 bg-black/50 px-4 py-3">
                <div className="mb-1 font-mono text-[11px] uppercase tracking-wide text-purple-300/80">macOS / Linux</div>
                <code className="block overflow-x-auto whitespace-nowrap font-mono text-sm text-zinc-100">
                  curl -fsSL https://openbin.ai/install-binny.sh | sh
                </code>
              </div>
              <div className="min-w-0 rounded-md border border-zinc-800 bg-black/50 px-4 py-3">
                <div className="mb-1 font-mono text-[11px] uppercase tracking-wide text-purple-300/80">Windows (PowerShell)</div>
                <code className="block overflow-x-auto whitespace-nowrap font-mono text-sm text-zinc-100">
                  irm https://openbin.ai/install-binny.ps1 | iex
                </code>
              </div>
            </div>
            <p className="mt-3 text-xs text-zinc-500">
              Then <code className="font-mono text-zinc-300">openbin login &amp;&amp; binny</code>. AGPL-3.0, source at{' '}
              <a href="https://github.com/openbin-ai/binny" target="_blank" rel="noopener noreferrer" className="text-purple-300 underline-offset-4 hover:underline">github.com/openbin-ai/binny</a>.
              {' '}How to use it: <Link to="/docs/binny" className="text-purple-300 underline-offset-4 hover:underline">BINNY docs</Link>.
            </p>
          </div>
        </section>

        <section id="blog" className="mx-auto max-w-4xl scroll-mt-20 px-6 pb-20">
          <div className="rounded-lg border border-purple-500/40 bg-zinc-950/85 p-6 sm:p-8">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.25em] text-purple-300">New · research blog</p>
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
              Write up what you found, next to the project it came from.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-zinc-200">
              The blog is rebuilt from your feedback, and it is now shared between
              OpenAPK and OpenBin. Markdown with a formatting toolbar, images you
              paste or drop straight in, drafts that save themselves, cover
              images and tags. Embed a project, a report or a hash and readers
              get a live card. Every post has a share link with a proper preview
              and an RSS feed, and posts show up in the community feed next to
              published projects.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/blog/new"
                className="rounded-md bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-500"
              >
                Write a post
              </Link>
              <Link
                to="/blog"
                className="rounded-md border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 hover:border-purple-400 hover:text-zinc-50"
              >
                Read the blog
              </Link>
            </div>
          </div>
        </section>

        <section id="byok" className="mx-auto max-w-4xl px-6 pb-20">
          <div className="rounded-lg border border-purple-500/30 bg-zinc-950/80 p-6 sm:p-8">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
              Bring your own key.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-zinc-200">
              OpenAPK ships no hosted LLM and proxies nothing. You add a key for
              Anthropic, OpenAI, Gemini, DeepSeek, Qwen, Kimi, any OpenAI-compatible
              endpoint or AWS Bedrock; it is stored encrypted, and every
              model call goes to <em className="not-italic text-purple-300">your</em>{' '}
              provider with <em className="not-italic text-purple-300">your</em>{' '}
              headers. The only AI bill is the one your provider sends you.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400">
              Your projects (the APK, the decompiled tree, reports, screenshots)
              live in the cloud, so you can open them from anywhere and share
              them with your team. Everything the agent proposes can be undone
              from the UI, and the whole platform is AGPL-3.0 on GitHub, so you
              can self-host it instead.
            </p>
          </div>
        </section>

        <section id="capabilities" className="mx-auto max-w-4xl px-6 pb-20">
          <h2 className="mb-3 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            What the agent does for you
          </h2>
          <p className="mb-10 max-w-2xl text-base text-zinc-400">
            The agent reads decompiled Java, Kotlin, smali, the manifest and
            resources the same way you would, across thousands of files at once.
            That makes the tedious parts of the workflow tractable.
          </p>
          <dl className="divide-y divide-zinc-800 border-y border-zinc-800">
            <Capability
              docs="/docs/workspace/identifiers-and-crypto"
              name="Identifier recovery"
              body="Reads ProGuard-mangled a/b/c and defpackage classes in context and proposes names, with its reasoning. You tick the ones you want, the rename is applied project-wide with word-boundary safety, and every rename can be reverted from the same panel."
            />
            <Capability
              docs="/docs/workspace/identifiers-and-crypto"
              name="Crypto reconstruction"
              body="Static signatures flag javax.crypto pipelines, hand-rolled XOR and Base64 obfuscators (Sketchware-style and friends), and custom decoder shapes. The agent writes a runnable Python decryptor and, when the algorithm maps cleanly, a CyberChef recipe URL you can hand to a teammate."
            />
            <Capability
              docs="/docs/workspace/identifiers-and-crypto"
              name="String decoding"
              body="After reconstructing the routine, OpenAPK collects every ciphertext literal that flows into the decoder's entry methods, dedupes them, and inlines the decoded output into the script."
            />
            <Capability
              docs="/docs/binny/light"
              name="BINNY light"
              body="Ask about the open file and BINNY reads other files and searches the tree when it needs to, with citations back to file and line. Ask it to highlight a finding, draft a report section or write a script and it does that on the project. Threads stay in your browser."
            />
            <Capability
              docs="/docs/reports"
              name="Evidence capture and reporting"
              body="Grab a region of the screen, annotate it with boxes, arrows, text or freehand, and insert it into a report section from the project gallery. Publish reports, or export them as Markdown with images inlined or as a print-ready PDF."
            />
            <Capability
              docs="/docs/community"
              name="Publish, fork, discuss"
              body="Share a finished report with the community feed, keep the project private or let readers browse the code. Upvote and discuss reports, follow researchers, message them directly, and share a project with teammates with roles."
            />
          </dl>
          <p className="mt-6 text-sm text-zinc-400">
            Everything above, click by click, is in the <Link to="/docs" className="text-purple-300 underline-offset-4 hover:underline">docs</Link>.
          </p>
        </section>

        <FeatureTour />

        <section id="features" className="mx-auto max-w-4xl px-6 pb-24">
          <h2 className="mb-8 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            Under the hood
          </h2>
          <div className="grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-2">
            <Feature
              title="Decompilation"
              body="JADX Java and Kotlin extraction, with smali, resources and the manifest one click away. Re-decompile with different options without re-uploading. Full-text search across the tree."
            />
            <Feature
              title="Your model, your keys"
              body="Per-user credentials for Anthropic, OpenAI, Gemini, DeepSeek, Qwen, Kimi, OpenAI-compatible endpoints or AWS Bedrock. Pick the model per call. Keys are encrypted at rest, and the same key works on OpenBin."
            />
            <Feature
              title="Reversible by design"
              body="Renames, decompiles and report edits can all be undone from the UI. BINNY only writes to highlights, the report or scripts when you ask it to, and every write carries your name. Audit trail per project."
            />
            <Feature
              title="Free and open source"
              body="Free for researchers. The whole stack (Spring Boot core, Postgres, Keycloak, S3, frontend) is AGPL-3.0 on GitHub: inspect it, contribute, or self-host it. No phone-home, no vendor analytics."
            />
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-6 pb-20">
          <a
            href="https://openbin.ai"
            target="_blank"
            rel="noopener noreferrer"
            className="group block rounded-lg border border-amber-500/30 bg-zinc-950/80 p-6 transition hover:border-amber-400/60 sm:p-7"
          >
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-amber-400/80">
              Part of The Open Binary Project
            </p>
            <h2 className="mt-3 text-xl font-semibold text-zinc-50">
              Native binaries? That is OpenBin<span className="text-amber-400">.ai</span>.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              The same agent on ELF, PE and Mach-O, with Ghidra doing the
              decompiling. Same account, same free and BYOK stance, built for
              the malware triage and vuln-research work OpenAPK does not cover.
            </p>
            <span className="mt-4 inline-block font-mono text-sm text-amber-400 group-hover:underline group-hover:underline-offset-4">
              openbin.ai
            </span>
          </a>
        </section>

        {/* AWS Open Source Credits thank-you. Mirrors SupportedByAws on the
            openbin.ai landing: text only (AWS trademark rules on logos), no
            dollar figure. */}
        <section id="aws" className="mx-auto max-w-4xl px-6 pb-20">
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 px-6 py-7 text-center sm:px-8">
            <p className="mb-2 font-mono text-xs uppercase tracking-[0.25em] text-purple-300">Supported by</p>
            <h2 className="text-xl font-semibold text-zinc-50 sm:text-2xl">
              OpenAPK runs on AWS, with credits from the AWS Open Source team.
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-zinc-300">
              The Open Binary Project has been accepted into the{' '}
              <a
                href="https://aws.amazon.com/opensource/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-purple-300 underline-offset-4 hover:underline"
              >
                AWS Open Source Credits Program
              </a>
              . Those credits pay for the servers behind the free tier, so researchers keep getting
              OpenAPK and OpenBin at no cost. Thank you to AWS and the AWS Open Source team for backing
              independent open source security tooling.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-6 pb-24 text-center">
          <h2 className="text-2xl font-semibold text-zinc-100 sm:text-3xl">
            Take it for a run.
          </h2>
          <p className="mt-3 text-sm text-zinc-400">
            Sign in, add your LLM provider key, and upload your first APK.
            Your key and your findings stay yours.
          </p>
          <div className="mt-6">
            {authed ? (
              <Link
                to="/projects"
                className="inline-block rounded-md bg-purple-600 px-5 py-2.5 text-sm font-medium text-white shadow-[0_6px_30px_rgba(124,58,237,0.45)] hover:bg-purple-500"
              >
                Go to projects
              </Link>
            ) : (
              <button
                onClick={startSignin}
                className="rounded-md bg-purple-600 px-5 py-2.5 text-sm font-medium text-white shadow-[0_6px_30px_rgba(124,58,237,0.45)] hover:bg-purple-500"
              >
                Sign in
              </button>
            )}
          </div>
        </section>

        <footer className="relative z-10 border-t border-zinc-900/80 bg-black/40 px-6 py-8 text-center text-xs text-zinc-400 backdrop-blur">
          <div className="flex flex-col items-center justify-center gap-1 sm:flex-row sm:gap-3">
            <span>OpenAPK.ai · Android Security Research Platform</span>
            <span className="hidden sm:inline">·</span>
            <span>Part of the <a href="https://openbin.ai" target="_blank" rel="noopener noreferrer" className="text-amber-400 hover:underline">OpenBin</a> family</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-[11px] tracking-wide text-zinc-500">
            <span>AGPL v3 · BYOK · Free for researchers</span>
            <span aria-hidden>·</span>
            <Link to="/terms" className="hover:text-zinc-300">Terms</Link>
            <span aria-hidden>·</span>
            <Link to="/privacy" className="hover:text-zinc-300">Privacy</Link>
            <span aria-hidden>·</span>
            <Link to="/docs" className="hover:text-zinc-300">Docs</Link>
            <span aria-hidden>·</span>
            <Link to="/community" className="hover:text-zinc-300">Community</Link>
            <span aria-hidden>·</span>
            <a href="https://github.com/openbin-ai/platform" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-300">Source</a>
            <span aria-hidden>·</span>
            <a href="https://discord.gg/qTu9NFFnjs" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-300">Discord</a>
            <span aria-hidden>·</span>
            <a href="mailto:husam@openbin.ai" className="hover:text-zinc-300">Contact</a>
            <span aria-hidden>·</span>
            <span>© {new Date().getFullYear()}</span>
          </div>
        </footer>
      </main>
    </div>
  )
}

// Plain text blocks, not cards: four peers of equal weight, and a border
// around each would only add chrome.
function Feature({ title, body }: { title: string; body: string }) {
  return (
    <div className="border-t border-zinc-800 pt-5">
      <h3 className="text-base font-semibold text-zinc-50">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">{body}</p>
    </div>
  )
}

function Capability({ name, body, docs }: { name: string; body: string; docs?: string }) {
  return (
    <div className="grid gap-2 py-5 sm:grid-cols-[14rem_1fr] sm:gap-8">
      <dt className="text-base font-semibold text-zinc-50">{name}</dt>
      <dd className="text-sm leading-relaxed text-zinc-300">
        {body}
        {docs && (
          <>
            {' '}
            <Link to={docs} className="whitespace-nowrap font-mono text-xs text-purple-300 underline-offset-4 hover:underline">Read the docs</Link>
          </>
        )}
      </dd>
    </div>
  )
}
