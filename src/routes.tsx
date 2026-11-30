import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Route, Routes } from 'react-router'

/** The product's routes, relative to where the shell mounts it (/scripts/*). */
export default function ScriptsRoutes() {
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
