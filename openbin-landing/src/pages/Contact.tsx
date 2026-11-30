import { useState, type FormEvent } from 'react'
import { BookOpen, Mail, ShieldAlert } from 'lucide-react'
import { PageHero, DiscordIcon } from '../components/ui'
import { usePageMeta } from '../lib/usePageMeta'
import { API_BASE, links } from '../site'

// Values must match ContactController.TOPICS in core; anything else is filed as "general".
const topics: { value: string; label: string }[] = [
  { value: 'general', label: 'General question' },
  { value: 'sponsorship', label: 'Sponsorship' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'press', label: 'Press' },
  { value: 'feedback', label: 'Feedback' },
]

type Status = 'idle' | 'sending' | 'sent' | 'throttled' | 'failed'

const field =
  'mt-1.5 block w-full rounded-md border border-zinc-700 bg-black/60 px-3.5 py-2.5 text-base text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400'
const labelClass = 'block text-sm font-medium text-zinc-200'

export default function Contact() {
  usePageMeta(
    'Contact — OpenBin',
    'Get in touch with the Open Binary Project: sponsorship, partnerships, press and general questions.',
    '/contact',
  )
  const [status, setStatus] = useState<Status>('idle')

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>
    setStatus('sending')
    try {
      const res = await fetch(`${API_BASE}/api/public/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (res.ok) {
        form.reset()
        setStatus('sent')
      } else {
        setStatus(res.status === 429 ? 'throttled' : 'failed')
      }
    } catch {
      setStatus('failed')
    }
  }

  return (
    <>
      <PageHero
        label="Contact"
        title="Get in touch."
        intro="Sponsorship, partnerships, press, or a question the docs did not answer. Messages go straight to the founder."
      />

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-12">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/85 p-6 sm:p-8">
            {status === 'sent' ? (
              <div role="status" className="py-10 text-center">
                <h2 className="text-2xl font-semibold text-zinc-50">Message sent.</h2>
                <p className="mt-3 text-base text-zinc-300">Thank you. You will get a reply at the address you gave.</p>
                <button type="button" onClick={() => setStatus('idle')} className="mt-6 text-amber-400 underline-offset-4 hover:underline">
                  Send another
                </button>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <label className={labelClass}>
                    Name
                    <input name="name" required maxLength={120} autoComplete="name" className={field} />
                  </label>
                  <label className={labelClass}>
                    Email
                    <input name="email" type="email" required maxLength={200} autoComplete="email" className={field} />
                  </label>
                </div>
                <label className={labelClass}>
                  Topic
                  <select name="topic" defaultValue="general" className={field}>
                    {topics.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </label>
                <label className={labelClass}>
                  Message
                  <textarea name="message" required minLength={10} maxLength={5000} rows={7} className={field} />
                </label>
                {/* Honeypot: hidden from people and from assistive tech, so only a
                    bot filling every field puts anything in it. */}
                <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                  <label>
                    Website
                    <input name="website" tabIndex={-1} autoComplete="off" />
                  </label>
                </div>

                {(status === 'throttled' || status === 'failed') && (
                  <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                    {status === 'throttled'
                      ? 'Too many messages were sent in the last hour, so this one did not go through.'
                      : 'The message did not go through.'}{' '}
                    Your text is still in the form. You can try again in a bit, or email{' '}
                    <a href={`mailto:${links.email}`} className="font-medium underline underline-offset-2">{links.email}</a>.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={status === 'sending'}
                  className="rounded-md bg-amber-400 px-6 py-3 text-base font-semibold text-black transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:cursor-wait disabled:opacity-60"
                >
                  {status === 'sending' ? 'Sending…' : 'Send message'}
                </button>
              </form>
            )}
          </div>

          <ul className="space-y-4">
            <Route
              icon={<ShieldAlert aria-hidden className="h-5 w-5" />}
              title="Found a vulnerability?"
              body="Please do not use this form. The security policy says how to report it privately."
              href={links.securityPolicy}
              linkLabel="Security policy"
              external
            />
            <Route
              icon={<DiscordIcon className="h-5 w-5" />}
              title="Need help with the app?"
              body="The Discord is the fastest place to get an answer, from the team or from other researchers."
              href={links.discord}
              linkLabel="Join the Discord"
              external
            />
            <Route
              icon={<BookOpen aria-hidden className="h-5 w-5" />}
              title="Looking for how something works?"
              body="Install notes, the workspace, BINNY and the CLI are all covered in the docs."
              href={links.docs}
              linkLabel="Read the docs"
            />
            <Route
              icon={<Mail aria-hidden className="h-5 w-5" />}
              title="Prefer email?"
              body="Write to the founder directly."
              href={`mailto:${links.email}`}
              linkLabel={links.email}
            />
          </ul>
        </div>
      </section>
    </>
  )
}

function Route({ icon, title, body, href, linkLabel, external }: { icon: React.ReactNode; title: string; body: string; href: string; linkLabel: string; external?: boolean }) {
  return (
    <li className="rounded-xl border border-zinc-800 bg-zinc-950/85 p-6">
      <div className="flex items-center gap-3 text-amber-400">
        {icon}
        <h2 className="text-lg font-semibold text-zinc-50">{title}</h2>
      </div>
      <p className="mt-2 text-base leading-relaxed text-zinc-300">{body}</p>
      <a
        href={href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="mt-3 inline-block break-all font-medium text-amber-400 underline-offset-4 hover:underline"
      >
        {linkLabel}
      </a>
    </li>
  )
}
