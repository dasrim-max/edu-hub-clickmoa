import { Routes, Route, Navigate } from 'react-router-dom'
import TeacherLogin from './pages/TeacherLogin.jsx'
import Dashboard from './pages/Dashboard.jsx'
import SlideEditor from './pages/SlideEditor.jsx'
import Present from './pages/Present.jsx'
import RoundCompare from './pages/RoundCompare.jsx'
import Join from './pages/Join.jsx'
import Play from './pages/Play.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/join" replace />} />
      <Route path="/teacher" element={<TeacherLogin />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/sets/:id/edit" element={<SlideEditor />} />
      <Route path="/sets/:id/present" element={<Present />} />
      <Route path="/sets/:id/compare" element={<RoundCompare />} />
      <Route path="/join" element={<Join />} />
      <Route path="/play/:roundId" element={<Play />} />
    </Routes>
  )
}
