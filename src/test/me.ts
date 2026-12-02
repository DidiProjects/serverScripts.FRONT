/** /v1/me as the session form reads it: one project, the seeded limits. */
export const ME = {
  username: 'ana',
  display_name: 'Ana',
  is_admin: false,
  projects: [{ slug: 'painel', name: 'Painel', kind: 'team', members: 2 }],
  limits: {
    cpus: [1, 8],
    cpus_default: 2,
    memory_mb_per_cpu: 2457,
    hours: [1, 12],
    duration: ['PT1H', 'PT12H'],
    duration_default: 'PT4H',
    concurrent_sessions: 2,
    weekly_scheduled_hours: 40,
  },
}
