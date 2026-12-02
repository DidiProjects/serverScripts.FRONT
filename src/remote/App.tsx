import Alert from '@mui/material/Alert'
import ScriptsRoutes from '@/routes'
import { type ShellContext, ShellReact, SUPPORTED_CONTRACT } from './shell'

/** The root the shell mounts at /scripts/* (exposed as ./App). No ThemeProvider: the shell's theme
 * applies, since MUI is a shared singleton. */
export default function App({ shell }: { shell: ShellContext }) {
  if (shell.contract !== SUPPORTED_CONTRACT) {
    return <Alert severity="warning">Atualize a página para usar o Servidor.</Alert>
  }
  return (
    <ShellReact.Provider value={shell}>
      <ScriptsRoutes />
    </ShellReact.Provider>
  )
}
