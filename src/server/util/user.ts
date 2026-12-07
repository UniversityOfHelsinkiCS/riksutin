export const getUserDisplayName = (user: { firstName?: string; lastName?: string; username: string }) =>
  [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username
