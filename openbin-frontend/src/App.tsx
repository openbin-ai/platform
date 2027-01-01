import { BrowserRouter, Navigate, Route, Routes, Link, useParams, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthProvider } from 'react-oidc-context'
import { RequireAuth } from '@shared/auth/RequireAuth'
import { StaleSessionRecovery } from '@shared/auth/StaleSessionRecovery'
import { TosGate } from '@shared/components/TosGate'
import { oidcConfig } from './auth/oidcConfig'
import { Layout } from './components/Layout'
import { SettingsLayout } from './components/SettingsLayout'
import { Home } from './pages/Home'
import { Projects } from './pages/Projects'
import { BundlePage } from './pages/BundlePage'
import { ProjectViewRoute } from './pages/ProjectViewRoute'
import { ProjectOverview } from './pages/ProjectOverview'
import { ApiKeys } from './pages/ApiKeys'
import { Report } from './pages/Report'
import { ReportPrint } from './pages/ReportPrint'
import { ReportTemplates } from './pages/ReportTemplates'
import { Plugins } from './pages/Plugins'
import { Usage } from './pages/Usage'
import { settingsExtensions } from './localExtensions'
import { PluginStore } from './pages/plugins/PluginStore'
import { PluginDetails } from './pages/plugins/PluginDetails'
import { CallGraph } from './pages/CallGraph'
import { Blog } from '@shared/blog/Blog'
import { BlogEditor } from '@shared/blog/BlogEditor'
import { BlogPostPage } from '@shared/blog/BlogPostPage'
import { BlogProvider, type BlogHost } from '@shared/blog/BlogContext'
import { RouteMeta } from '@shared/seo/usePageMeta'
import { NotFoundPage } from '@shared/components/NotFoundPage'
import { Markdown } from './components/Markdown'
import { Ctf } from './pages/Ctf'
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

const BLOG_HOST: BlogHost = {
  Markdown,
  appName: 'OpenBin',
  router: { Link, useParams, useNavigate, useSearchParams },
}

// OpenBin frontend. Mirrors openapk-frontend's auth scaffolding (same
// Keycloak realm, different OIDC client_id) so a user logged in on either
// site can cross over without re-authenticating.
//
// IMPORTANT: `/` is the OIDC redirect_uri (see shared/auth/oidcConfig.ts).
// It MUST render real content directly, never a <Navigate>. A redirect at
// this path would rewrite the URL and strip the ?code=...&state=... query
// params before AuthProvider can consume them — which silently breaks the
// callback and re-triggers signinRedirect in a loop. Home (dashboard) is
// rendered at index so the callback lands on a real component.
//
// Inside a project, Layout drops the navbar and footer: the workspace uses the
// full viewport like an IDE and brings its own bar (components/WorkbenchBar).
export default function App() {
  return (
    <AuthProvider {...oidcConfig}>
      <StaleSessionRecovery />
      <BrowserRouter>
        <BlogProvider value={BLOG_HOST}>
        <RouteMeta app="openbin" useLocation={useLocation} />
        <Routes>
          {/* Anonymous-readable pages — same Layout chrome as the authed
              app (the navbar must not change shape between tabs), but no
              RequireAuth/TosGate so signed-out visitors can browse. */}
          <Route element={<Layout />}>
            <Route path="blog" element={<Blog />} />
            <Route path="blog/:slug" element={<BlogPostPage />} />
            <Route path="community" element={<Community />} />
            <Route path="ctf" element={<Ctf />} />
            <Route path="ctf/:slug" element={<Ctf />} />
            <Route path="plugins" element={<PluginStore />} />
            <Route path="plugins/:id" element={<PluginDetails />} />
            <Route path="community/researchers" element={<ResearcherSearch />} />
            <Route path="community/reports/:id" element={<CommunityReport />} />
            {/* Anonymous read-only project view — shareable public link. */}
            <Route path="public/projects/:id" element={<PublicProject />} />
            {/* Public researcher profile — anonymous-readable, shareable. */}
            <Route path="u/:id" element={<AuthorProfilePage />} />
            <Route path="u/:id/followers" element={<FollowListPage mode="followers" />} />
            <Route path="u/:id/following" element={<FollowListPage mode="following" />} />
            <Route path="terms" element={<Terms />} />
            <Route path="privacy" element={<Privacy />} />
            {/* How-to guide — anonymous-readable so prospective users can
                read it before signing in. */}
            <Route path="docs/*" element={<Docs />} />
            <Route path="*" element={<NotFoundPage Link={Link} />} />
          </Route>

          {/* Print view is chrome-free (no Layout) so what you see is what
              you print — matches openapk's /projects/:id/report/print. */}
          <Route
            path="projects/:id/report/print"
            element={
              <RequireAuth>
                <TosGate accent="purple"><ReportPrint /></TosGate>
              </RequireAuth>
            }
          />
          {/* Call graph is full-viewport like ProjectView — graph needs every
              pixel for the canvas + side rails. No Layout wrapper. */}
          <Route
            path="projects/:id/graph"
            element={
              <RequireAuth>
                <TosGate accent="purple"><CallGraph /></TosGate>
              </RequireAuth>
            }
          />
          <Route
            element={
              <RequireAuth>
                <TosGate accent="purple"><Layout /></TosGate>
              </RequireAuth>
            }
          >
            <Route index element={<Home />} />
            <Route path="dashboard" element={<Home />} />
            <Route path="projects" element={<Projects />} />
            <Route path="messages" element={<Messages />} />
            <Route path="messages/:id" element={<Messages />} />
            <Route path="blog/new" element={<BlogEditor />} />
            <Route path="blog/:id/edit" element={<BlogEditor />} />
            {/* Project-level page (settings, members, samples); the workspace
                below stays the per-sample code view so deep links keep working. */}
            <Route path="projects/:id/overview" element={<ProjectOverview />} />
            <Route path="projects/:id" element={<ProjectViewRoute />} />
            <Route path="projects/:id/report" element={<Report />} />
            {/* Bundle overview — the repo-style home for a multi-binary sample. */}
            <Route path="bundles/:id" element={<BundlePage />} />
            {/* Settings is a tabbed page (was a navbar dropdown); each tab
                keeps its own URL so old bookmarks still resolve. */}
            <Route path="settings" element={<SettingsLayout />}>
              <Route index element={<Navigate to="profile" replace />} />
              <Route path="profile" element={<Profile />} />
              <Route path="api-keys" element={<ApiKeys />} />
              <Route path="report-templates" element={<ReportTemplates />} />
              <Route path="plugins" element={<Plugins />} />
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
