import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Standalone from './Standalone'

test('the portal opens on its own with the trem theme', () => {
  render(
    <MemoryRouter>
      <Standalone />
    </MemoryRouter>,
  )
  expect(screen.getByRole('heading', { name: 'serverScripts' })).toBeInTheDocument()
})
