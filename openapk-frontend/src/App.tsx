import { BrowserRouter, Navigate, Route, Routes, Link, useParams, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthProvider } from 'react-oidc-context'
import { oidcConfig } from './auth/oidcConfig'
import { RequireAuth } from './auth/RequireAuth'
import { StaleSessionRecovery } from '@shared/auth/StaleSessionRecovery'
import { TosGate } from '@shared/components/TosGate'
import { Layout } from './components/Layout'
import { SettingsLayout } from './components/SettingsLayout'
import { Landing } from './pages/Landing'
import { Home } from './pages/Home'
import { ApiKeys } from './pages/ApiKeys'
import { Projects } from './pages/Projects'
import { ProjectView } from './pages/ProjectView'
import { Report } from './pages/Report'
import { ReportPrint } from './pages/ReportPrint'
import { ReportTemplates } from './pages/ReportTemplates'
import { Usage } from './pages/Usage'
import { settingsExtensions } from './localExtensions'
import { Community } from './pages/Community'
import { CommunityReport } from './pages/CommunityReport'
import { PublicProject } from './pages/PublicProject'
import { AuthorProfilePage } from './pages/AuthorProfilePage'
import { Messages } from './pages/Messages'
import { FollowListPage } from './pages/FollowListPage'
import { ResearcherSearch } from './pages/ResearcherSearch'
import { Terms } from './pages/Terms'
import { Privacy } from './pages/Privacy'
import { Docs } from './pages/Docs'
import { Profile } from './pages/Profile'
import { Blog } from '@shared/blog/Blog'
import { BlogEditor } from '@shared/blog/BlogEditor'
import { BlogPostPage } from '@shared/blog/BlogPostPage'
import { BlogProvider, type BlogHost } from '@shared/blog/BlogContext'
import { RouteMeta } from '@shared/seo/usePageMeta'
import { NotFoundPage } from '@shared/components/NotFoundPage'
import { Markdown } from './components/Markdown'

// One blog, both apps: same posts, same API. See shared/blog/.
const BLOG_HOST: BlogHost = {
  Markdown,
  appName: 'OpenAPK',
  router: { Link, useParams, useNavigate, useSearchParams },
}

export default function App() {
  return (
    <AuthProvider {...oidcConfig}>
      <StaleSessionRecovery />
      <BrowserRouter>
        <BlogProvider value={BLOG_HOST}>
        <RouteMeta app="openapk" useLocation={useLocation} />
        <Routes>
          {/* Public marketing landing — no auth required. */}
          <Route path="/" element={<Landing />} />

          {/* Anonymous-readable pages — same Layout chrome as the authed
              app (the navbar must not change shape between tabs), but no
              RequireAuth/TosGate so signed-out visitors can browse. */}
          <Route element={<Layout />}>
            <Route path="/community" element={<Community />} />
            <Route path="/community/researchers" element={<ResearcherSearch />} />
            <Route path="/community/reports/:id" element={<CommunityReport />} />
            {/* Anonymous read-only project view — shareable public link. */}
            <Route path="/public/projects/:id" element={<PublicProject />} />
            {/* Public researcher profile. Mirrors /community in that it's
                accessible anonymously and shareable as a link. */}
            <Route path="/u/:id" element={<AuthorProfilePage />} />
            <Route path="/u/:id/followers" element={<FollowListPage mode="followers" />} />
            <Route path="/u/:id/following" element={<FollowListPage mode="following" />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            {/* Docs: anonymous-readable so prospective users can read them
                before signing in. Content is shared with OpenBin. */}
            <Route path="/docs/*" element={<Docs />} />
            <Route path="*" element={<NotFoundPage Link={Link} />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPostPage />} />
          </Route>

          {/* Print view is chrome-free (no Layout) so what you see is what you print. */}
          <Route
            path="/projects/:id/report/print"
            element={
              <RequireAuth>
                <TosGate accent="amber"><ReportPrint /></TosGate>
              </RequireAuth>
            }
          />
          <Route
            element={
              <RequireAuth>
                <TosGate accent="amber"><Layout /></TosGate>
              </RequireAuth>
            }
          >
            <Route path="/dashboard" element={<Home />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/messages/:id" element={<Messages />} />
            <Route path="/blog/new" element={<BlogEditor />} />
            <Route path="/blog/:id/edit" element={<BlogEditor />} />
            <Route path="/projects/:id" element={<ProjectView />} />
            <Route path="/projects/:id/report" element={<Report />} />
            {/* Settings is a tabbed page (was a navbar dropdown); each tab
                keeps its own URL so old bookmarks still resolve. */}
            <Route path="/settings" element={<SettingsLayout />}>
              <Route index element={<Navigate to="profile" replace />} />
              <Route path="profile" element={<Profile />} />
              <Route path="api-keys" element={<ApiKeys />} />
              <Route path="report-templates" element={<ReportTemplates />} />
              <Route path="usage" element={<Usage />} />
              {settingsExtensions.map((x) => (
                <Route key={x.path} path={x.path} element={x.element} />
              ))}
            </Route>
          </Route>
        </Routes>
        </BlogProvider>
      </BrowserRouter>
    </AuthProvider>
  )
}
