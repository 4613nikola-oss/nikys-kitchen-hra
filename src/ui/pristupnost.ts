// Přístupnost: nastavení, která si člověk zvolil v systému nebo v prohlížeči.

/** Má zapnuté „omezit pohyb“ → animace vynecháme (stejně jako na webu a v appce) */
export function chceOmezitPohyb(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
