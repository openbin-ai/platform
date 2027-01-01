import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import Home from './pages/Home'
import Binny from './pages/Binny'
import Crew from './pages/Crew'
import Plugins from './pages/Plugins'
import Plugin from './pages/Plugin'
import About from './pages/About'
import Contact from './pages/Contact'
import NotFound from './pages/NotFound'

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
        <Route path="plugins" element={<Plugins />} />
        <Route path="plugins/:id" element={<Plugin />} />
        <Route path="about" element={<About />} />
        <Route path="contact" element={<Contact />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
