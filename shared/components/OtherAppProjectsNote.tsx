import { useAppUrl, type AppId } from '@shared/api/siblingApps'

/**
 * One line under a project list saying how many of the account's projects
 * live in the other app, with a link there. Renders nothing at zero, so a
 * user of only one app never sees it.
 */
export function OtherAppProjectsNote({ otherApp, count, linkClass }: {
  /** The app the hidden projects belong to. */
  otherApp: AppId
  count: number
  linkClass: string
}) {
  const url = useAppUrl(otherApp)
  if (count <= 0) return null
  const what = otherApp === 'openbin' ? 'native binary and script' : 'Android'
  const name = otherApp === 'openbin' ? 'OpenBin' : 'OpenAPK'
  return (
    <p className="text-sm text-zinc-500">
      You also have {count} {what} {count === 1 ? 'project' : 'projects'}. {count === 1 ? 'It lives' : 'They live'} in {name}.{' '}
      <a href={`${url}/projects`} className={linkClass}>Open {name} →</a>
    </p>
  )
}
