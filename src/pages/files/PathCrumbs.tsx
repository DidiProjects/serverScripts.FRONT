import Breadcrumbs from '@mui/material/Breadcrumbs'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'

/** The current folder as clickable crumbs; the first is the project's root. */
export function PathCrumbs({ path, onOpen }: { path: string; onOpen: (path: string) => void }) {
  const parts = path ? path.split('/') : []
  const crumbs = [{ label: 'Projeto', path: '' }, ...parts.map((part, i) => ({ label: part, path: parts.slice(0, i + 1).join('/') }))]
  return (
    <Breadcrumbs aria-label="Pasta atual">
      {crumbs.map((crumb, i) =>
        i === crumbs.length - 1 ? (
          <Typography key={crumb.path} color="text.primary" sx={{ fontWeight: 700 }}>
            {crumb.label}
          </Typography>
        ) : (
          <Link key={crumb.path} component="button" type="button" underline="hover" onClick={() => onOpen(crumb.path)}>
            {crumb.label}
          </Link>
        ),
      )}
    </Breadcrumbs>
  )
}
