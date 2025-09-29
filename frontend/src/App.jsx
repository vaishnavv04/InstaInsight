import { BrowserRouter, Routes, Route } from 'react-router-dom'
import ProfilePage from './pages/ProfilePage'

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen w-screen bg-gray-900 text-white">
        <Routes>
          <Route path="/" element={<ProfilePage />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
