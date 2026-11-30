import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { theme } from '@/theme'
import App from './App'

/** The portal on its own (npm start, port 3014), with the trem's theme the shell would give it. */
export default function Standalone() {
  return (
    <ThemeProvider theme={theme} defaultMode="system">
      <CssBaseline />
      <App />
    </ThemeProvider>
  )
}
