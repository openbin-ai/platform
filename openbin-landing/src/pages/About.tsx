import { Link } from 'react-router-dom'
import { PageHero, SectionHeading, DiscordIcon, primaryButton, secondaryButton } from '../components/ui'
import { SupportedByAws } from '../components/SupportedByAws'
import { usePageMeta } from '../lib/usePageMeta'
import { coreTeam, founder, hallOfFame, obaTeam, securityThanks, xUrl } from '../data/people'
import { links } from '../site'

const xLink = 'font-mono text-sm text-amber-400 underline-offset-4 hover:underline'
const external = { target: '_blank', rel: 'noopener noreferrer' } as const

export default function About() {
  usePageMeta(
    'About — The Open Binary Project | OpenBin',
    'OpenBin is a free, open source (AGPL) platform for collaborative reverse engineering. Meet the founder, the core team, the OBA CTF team and the researchers who make it safer.',
    '/about',
  )
  return (
    <>
      <PageHero
        label="About · The Open Binary Project"
        title="Reverse engineering, done in the open."
        intro="OpenBin is a free, open source workspace where researchers decompile a sample, work out what it does, publish the report, and build on each other's work."
      />

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
          <div>
            <p className="mb-3 font-mono text-xs uppercase tracking-[0.3em] text-amber-400/90">The project</p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-4xl">
              What it is, and what it will stay.
            </h2>
          </div>
          <div className="space-y-6 text-lg leading-relaxed text-zinc-200">
            <p>
              Most reverse engineering ends up in private notes and threads that are hard to find a
              year later. OpenBin gives that work a shared home: publish a report, let someone fork
              the project and extend it, and the record of how a sample works grows in public with
              the researchers' names on it.
            </p>
            <p>
              There are three parts. OpenBin for native binaries, OpenAPK for Android apps, and
              BINNY, the open source agent that reads the code with you. One account covers all of it.
            </p>
            <p>
              The whole platform is AGPL on GitHub and free for researchers. You bring your own
              model key, so the only AI bill is the one your provider sends you.
            </p>
            <p className="flex flex-wrap gap-x-6 gap-y-2 text-base">
              <a href={links.github} {...external} className="text-amber-400 underline-offset-4 hover:underline">Platform source</a>
              <a href={links.binnyRepo} {...external} className="text-amber-400 underline-offset-4 hover:underline">BINNY source</a>
              <a href={links.contributing} {...external} className="text-amber-400 underline-offset-4 hover:underline">How to contribute</a>
            </p>
          </div>
        </div>
      </section>

      <section id="founder" className="mx-auto max-w-6xl scroll-mt-20 px-6 pb-20">
        <SectionHeading label="Founder" title="Who started it." />
        <div className="rounded-xl border border-amber-500/40 bg-zinc-950/85 p-7 sm:p-10">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-amber-400/90">{founder.role}</p>
          <h3 className="mt-1 text-4xl font-semibold tracking-tight text-zinc-50">{founder.name}</h3>
          <a href={xUrl(founder.handle)} {...external} className={`mt-1 inline-block ${xLink}`}>{founder.handle}</a>
          <p className="mt-5 max-w-3xl text-lg leading-relaxed text-zinc-200">
            Founded the Open Binary Project and builds OpenBin, OpenAPK and BINNY.
          </p>
          <blockquote className="mt-6 max-w-3xl border-l-2 border-amber-500/50 pl-5 text-lg italic leading-relaxed text-zinc-300">
            To everyone on this page: thank you for building this with me. I owe you all.
          </blockquote>
        </div>
      </section>

      <section id="team" className="mx-auto max-w-6xl scroll-mt-20 px-6 pb-20">
        <SectionHeading
          label="Core team"
          title="The volunteers who keep it running."
          intro="They give the project their time, and it would not be what it is without them."
        />
        <ul className="grid gap-5 lg:grid-cols-3">
          {coreTeam.map((p) => (
            <li key={p.handle} className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-950/85 p-7">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-amber-400/90">{p.role}</p>
              <h3 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-50">{p.name}</h3>
              <a href={xUrl(p.handle)} {...external} className={`mt-1 self-start break-all ${xLink}`}>{p.handle}</a>
              <p className="mt-4 text-base leading-relaxed text-zinc-300">{p.what}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="oba" className="mx-auto max-w-6xl scroll-mt-20 px-6 pb-20">
        <SectionHeading
          label="OBA · the OpenBin CTF team"
          title="The team that plays under the OpenBin name."
        />
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {obaTeam.map((p) => (
            <li key={p.handle}>
              <a
                href={xUrl(p.handle)}
                {...external}
                className="flex h-full flex-col items-center rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 py-5 text-center transition hover:border-amber-500/50"
              >
                <span className="text-base font-semibold text-zinc-50">{p.name ?? p.handle.slice(1)}</span>
                <span className="mt-1 break-all font-mono text-xs text-amber-400">{p.handle}</span>
                {p.badge && (
                  <span className="mt-3 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.12em] text-amber-200">{p.badge}</span>
                )}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-base text-zinc-400">
          OpenBin also runs a weekly CTF for everyone.{' '}
          <a href={`${links.docs}/community/ctf`} className="text-amber-400 underline-offset-4 hover:underline">How it works</a>
        </p>
      </section>

      <section id="security-thanks" className="mx-auto max-w-6xl scroll-mt-20 px-6 pb-20">
        <SectionHeading
          label="Security thanks"
          title="The researchers who make OpenBin safer."
          intro="Each of them found a vulnerability and reported it privately so it could be fixed."
        />
        <ul className="grid gap-5 lg:grid-cols-2">
          {securityThanks.map(({ handle, x, github, what }) => (
            <li key={handle} className="rounded-xl border border-zinc-800 bg-zinc-950/85 p-7">
              <h3 className="font-mono text-xl font-semibold text-amber-400">@{handle}</h3>
              <p className="mt-2 text-base leading-relaxed text-zinc-300">{what}</p>
              <p className="mt-3 flex items-center gap-5 text-sm">
                {x && <a href={`https://x.com/${x}`} {...external} className="text-amber-400 underline-offset-4 hover:underline">X</a>}
                {github && <a href={`https://github.com/${github}`} {...external} className="text-amber-400 underline-offset-4 hover:underline">GitHub</a>}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-base text-zinc-400">
          Found something? See our{' '}
          <a href={links.securityPolicy} {...external} className="text-amber-400 underline-offset-4 hover:underline">security policy</a>{' '}
          for how to report it.
        </p>
      </section>

      <section id="hall-of-fame" className="mx-auto max-w-6xl scroll-mt-20 px-6 pb-20">
        <SectionHeading
          label="Hall of fame"
          title="The researchers who stood on BINness through beta."
          intro="Answering questions in Discord, publishing research, and building this community into what it is today."
        />
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {hallOfFame.map(({ handle, name }) => (
            <li key={handle}>
              <a
                href={xUrl(handle)}
                {...external}
                className="flex h-full flex-col items-center rounded-lg border border-zinc-800 bg-zinc-950/80 px-4 py-5 text-center transition hover:border-amber-500/50"
              >
                <span className="text-base font-semibold text-zinc-50">{name}</span>
                <span className="mt-1 break-all font-mono text-xs text-amber-400">{handle}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <SupportedByAws />

      <section className="mx-auto max-w-3xl px-6 pb-24 text-center">
        <h2 className="text-3xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-4xl">Want your name here?</h2>
        <p className="mt-5 text-lg leading-relaxed text-zinc-200">
          Join the Discord and start publishing. That is how everyone above got on this page.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <a href={links.discord} {...external} className={`inline-flex items-center gap-2 ${primaryButton}`}>
            <DiscordIcon className="h-5 w-5" /> Join the Discord
          </a>
          <Link to="/contact" className={secondaryButton}>Contact us</Link>
        </div>
      </section>
    </>
  )
}
