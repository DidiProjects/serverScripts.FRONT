/** Texts the screens show, keyed by the API's codes (docs/ARQUITETURA.md section 3): no error text
 * comes ready from the API to the screen. */

export const errors: Record<string, string> = {
  not_found: 'Não encontrado, ou você não é membro deste projeto.',
  forbidden: 'Você não tem permissão para isso.',
  unauthorized: 'Sua sessão expirou. Entre de novo.',
  project_locked: 'Outra sessão está aberta ou marcada neste projeto nesse período.',
  project_in_use: 'Outra pessoa está usando o projeto agora. Tente quando a sessão dela terminar.',
  slot_taken: 'Esse período acabou de ser ocupado. Escolha outro.',
  cannot_extend: 'Não dá para estender: o tempo depois desta sessão já está reservado.',
  reservation_conflict: 'Esse período não tem núcleos livres.',
  repo_unreachable: 'A plataforma não alcança esse repositório: instale o app da plataforma nele no GitHub.',
  limit_exceeded: 'Fora dos limites permitidos.',
  weekly_hours_exceeded: 'Você já usou as horas agendadas desta semana.',
  too_many_sessions: 'Você já tem o máximo de sessões ao mesmo tempo.',
  quota_exceeded: 'O espaço do projeto acabou.',
  invalid_path: 'Nomes não podem ter / nem começar com ponto.',
  server_paused: 'O servidor está pausado pelo administrador. Tente mais tarde.',
  already_exists: 'Já existe um arquivo ou pasta com esse nome aqui.',
  invalid_request: 'Algum campo está fora do esperado.',
  method_not_allowed: 'Operação não permitida.',
  payload_too_large: 'O envio é grande demais.',
  platform_unavailable: 'A plataforma não respondeu agora. Tente de novo em instantes.',
  internal_error: 'Algo deu errado no servidor. Tente de novo em instantes.',
  network: 'Sem conexão com o servidor. Verifique sua internet e tente de novo.',
}

export const UNKNOWN_ERROR = 'Algo deu errado. Tente de novo.'

export function errorText(code: string): string {
  return errors[code] ?? UNKNOWN_ERROR
}
