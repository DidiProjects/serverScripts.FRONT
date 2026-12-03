import { Navigate, Route, Routes } from 'react-router'
import { AdminGate } from '@/pages/admin/AdminGate'
import AuditPage from '@/pages/admin/AuditPage'
import AdminHistoryPage from '@/pages/admin/HistoryPage'
import LimitsPage from '@/pages/admin/LimitsPage'
import ProjectsPage from '@/pages/admin/ProjectsPage'
import QueuePage from '@/pages/admin/QueuePage'
import ReservationsPage from '@/pages/admin/ReservationsPage'
import ServerPage from '@/pages/admin/ServerPage'
import ServicesPage from '@/pages/admin/ServicesPage'
import SoftwarePage from '@/pages/admin/SoftwarePage'
import FilesPage from '@/pages/files/FilesPage'
import HistoryPage from '@/pages/sessions/HistoryPage'
import NewSessionPage from '@/pages/sessions/NewSessionPage'
import SessionsPage from '@/pages/sessions/SessionsPage'
import InvitePage from '@/pages/invite/InvitePage'

/** The product's routes, relative to where the shell mounts it (/scripts/*). */
export default function ScriptsRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="arquivos" replace />} />
      <Route path="arquivos" element={<FilesPage />} />
      <Route path="sessoes" element={<SessionsPage />} />
      <Route path="sessoes/historico" element={<HistoryPage />} />
      <Route path="sessoes/nova" element={<NewSessionPage />} />
      <Route path="convite" element={<InvitePage />} />
      <Route path="admin/servidor" element={<AdminGate><ServerPage /></AdminGate>} />
      <Route path="admin/fila" element={<AdminGate><QueuePage /></AdminGate>} />
      <Route path="admin/limites" element={<AdminGate><LimitsPage /></AdminGate>} />
      <Route path="admin/projetos" element={<AdminGate><ProjectsPage /></AdminGate>} />
      <Route path="admin/software" element={<AdminGate><SoftwarePage /></AdminGate>} />
      <Route path="admin/reservas" element={<AdminGate><ReservationsPage /></AdminGate>} />
      <Route path="admin/servicos" element={<AdminGate><ServicesPage /></AdminGate>} />
      <Route path="admin/auditoria" element={<AdminGate><AuditPage /></AdminGate>} />
      <Route path="admin/historico" element={<AdminGate><AdminHistoryPage /></AdminGate>} />
      <Route path="admin/ia" element={<Navigate to="../admin/historico" replace />} />
    </Routes>
  )
}
