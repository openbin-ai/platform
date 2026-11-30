import { useTrySample, type OwnedProjectRef } from '@shared/api/samples'

/**
 * Inline "try a sample project" link for empty states. Renders nothing when
 * the deployment has no sample, so callers can drop it into a sentence
 * unconditionally; `lead` is the text joining it to that sentence.
 */
export function TrySampleLink({ owned, onOpen, lead = ' Or ', className }: {
  owned: OwnedProjectRef[] | null
  onOpen: (projectId: string) => void
  lead?: string
  className: string
}) {
  const { sample, existingForkId, open, busy, error } = useTrySample(owned, onOpen)
  if (!sample) return null
  return (
    <>
      {lead}
      <button type="button" onClick={() => void open()} disabled={busy} className={className}>
        {busy ? 'opening the sample…' : existingForkId ? 'reopen the sample project' : 'try a sample project'}
      </button>
      {' '}(no install needed).
      {error && <span role="alert" className="ml-2 text-red-400">{error}</span>}
    </>
  )
}
