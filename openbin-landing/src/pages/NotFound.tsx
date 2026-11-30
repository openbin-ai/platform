import { Link } from 'react-router-dom'
import { PageHero, primaryButton } from '../components/ui'
import { usePageMeta } from '../lib/usePageMeta'

// CloudFront answers every unknown path with index.html, so a mistyped URL
// lands here rather than on a server 404.
export default function NotFound() {
  usePageMeta('Page not found — OpenBin', 'This page does not exist.', '/')
  return (
    <PageHero label="404" title="Nothing at this address." intro="The page may have moved when the site was reorganised.">
      <div className="mt-8">
        <Link to="/" className={primaryButton}>Back to the home page</Link>
      </div>
    </PageHero>
  )
}
