import Box from '@mui/material/Box'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import { Link as RouterLink } from 'react-router'

/** Sessões' header: Iniciar (open sessions and the IDEs) and Histórico, as two routes. */
export function SessionTabs({ current }: { current: 'iniciar' | 'historico' }) {
  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <Typography variant="h1">Sessões</Typography>
      <Tabs value={current} aria-label="Sessões" variant="scrollable" allowScrollButtonsMobile>
        <Tab value="iniciar" label="Iniciar" component={RouterLink} to="../sessoes" />
        <Tab value="historico" label="Histórico" component={RouterLink} to="../sessoes/historico" />
      </Tabs>
    </Box>
  )
}
