import Alert from '@mui/material/Alert'
import type { ReactNode } from 'react'
import { manifest } from '@/remote/manifest'
import { useShell } from '@/remote/shell'

/** The admin screens need the admin group and a second factor at login, as the API does; the shell
 * hides the menu otherwise, and a typed URL lands here. */
export function AdminGate({ children }: { children: ReactNode }) {
  const { user } = useShell()
  if (!manifest.adminWhen(user.groups, user.mfa)) {
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Só o admin, entrando com o segundo fator, usa estas telas.
      </Alert>
    )
  }
  return <>{children}</>
}
