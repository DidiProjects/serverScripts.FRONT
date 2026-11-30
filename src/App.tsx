import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Route, Routes } from 'react-router'

/** The product's routes, relative: the shell mounts them at /scripts/*. */
export default function App() {
  return (
    <Routes>
      <Route
        index
        element={
          <Box sx={{ p: 3 }}>
            <Typography variant="h1">serverScripts</Typography>
            <Typography color="text.secondary">Arquivos e sessões de IDE dos seus projetos.</Typography>
          </Box>
        }
      />
    </Routes>
  )
}
