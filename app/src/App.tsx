import { Routes, Route } from 'react-router-dom'
import Home from './pages/Home'
import Config from './pages/Config'
import MobileDemo from './pages/MobileDemo'
import Monitor from './pages/Monitor'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/config" element={<Config />} />
      <Route path="/demo" element={<MobileDemo />} />
      <Route path="/monitor" element={<Monitor />} />
    </Routes>
  )
}
