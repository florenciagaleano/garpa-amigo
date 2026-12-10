/** Los tokens son 64 caracteres hex: se descarta cualquier otra cosa sin consultar la base. */
export function isValidTokenShape(token: string): boolean {
  return /^[0-9a-f]{64}$/.test(token);
}

export function inviteUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/u/${token}`;
}

/** Link de solo lectura al resumen final. */
export function summaryUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/r/${token}`;
}
