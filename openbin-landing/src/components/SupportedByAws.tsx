/**
 * AWS Open Source Credits Program thank-you. One band, text only: AWS's
 * trademark guidelines are strict about logos implying endorsement, and the
 * sentence carries it anyway. No dollar figure on purpose. Mirrored on the
 * openapk.ai landing.
 */
export function SupportedByAws() {
  return (
    <section id="aws" className="mx-auto max-w-5xl px-6 pb-24">
      <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 px-7 py-8 text-center sm:px-10">
        <p className="mb-3 font-mono text-xs uppercase tracking-[0.3em] text-amber-400/90">Supported by</p>
        <h2 className="text-2xl font-semibold leading-tight tracking-tight text-zinc-50 sm:text-3xl">
          OpenBin runs on AWS, with credits from the AWS Open Source team.
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-300">
          The Open Binary Project has been accepted into the{' '}
          <a
            href="https://aws.amazon.com/opensource/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-amber-400 underline-offset-4 hover:underline"
          >
            AWS Open Source Credits Program
          </a>
          . Those credits pay for the servers behind the free tier, so researchers keep getting
          OpenBin and OpenAPK at no cost. Thank you to AWS and the AWS Open Source team for backing
          independent open source security tooling.
        </p>
      </div>
    </section>
  )
}
