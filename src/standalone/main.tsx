import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from '@/remote/App'
import { theme } from '@/theme'
import { fakeShell } from './FakeShell'

// Isolated mode (npm start, 3014): a fake shell and the trem's theme, which the real shell gives.
const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

createRoot(root).render(
  <StrictMode>
    <ThemeProvider theme={theme} defaultMode="system">
      <CssBaseline />
      <BrowserRouter>
        <App shell={fakeShell()} />
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
)
