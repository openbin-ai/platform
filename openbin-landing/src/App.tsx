import { useEffect } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { Layout } from './components/Layout'
import Home from './pages/Home'
import Binny from './pages/Binny'
import Crew from './pages/Crew'
import About from './pages/About'
import Contact from './pages/Contact'
import NotFound from './pages/NotFound'
import { links } from './site'

// Real paths, not hash routes: the CloudFront distribution in front of the
// bucket serves index.html for any path it has no object for, so /about
// loads this app and the router takes it from there.
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="binny" element={<Binny />} />
        <Route path="crew" element={<Crew />} />
        {/* `binny plugin` prints these two addresses. */}
        <Route path="plugins" element={<Navigate to="/binny#plugins" replace />} />
        <Route path="plugins/:id" element={<ToStore />} />
        <Route path="about" element={<About />} />
        <Route path="contact" element={<Contact />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

/** A plugin's own page lives in the app. */
function ToStore() {
  const { id = '' } = useParams()
  useEffect(() => {
    window.location.replace(`${links.plugins}/${encodeURIComponent(id)}`)
  }, [id])
  return null
}
