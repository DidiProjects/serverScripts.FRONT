import svarCss from '@svar-ui/react-filemanager/all.css?inline'
import { ICONS_CSS } from './icons'

const ID = 'scripts-svar-filemanager'

// The remote's CSS files would be fetched from the shell's origin, so SVAR's stylesheet goes in as
// a <style>, without its @font-face rules (they load fonts from cdn.svar.dev).
const CSS = `${svarCss.replace(/@font-face\s*\{[^}]*\}/g, '')}\n${ICONS_CSS}`

export function ensureSvarStyles() {
  if (typeof document === 'undefined' || document.getElementById(ID)) return
  const style = document.createElement('style')
  style.id = ID
  style.textContent = CSS
  document.head.appendChild(style)
}
