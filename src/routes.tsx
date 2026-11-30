import { Navigate, Route, Routes } from 'react-router'
import FilesPage from '@/pages/files/FilesPage'
import NewSessionPage from '@/pages/sessions/NewSessionPage'
import SessionsPage from '@/pages/sessions/SessionsPage'

/** The product's routes, relative to where the shell mounts it (/scripts/*). */
export default function ScriptsRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="arquivos" replace />} />
      <Route path="arquivos" element={<FilesPage />} />
      <Route path="sessoes" element={<SessionsPage />} />
      <Route path="sessoes/nova" element={<NewSessionPage />} />
    </Routes>
  )
}
