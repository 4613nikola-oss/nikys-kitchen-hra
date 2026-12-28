// Na čem se hraje. Hra se podle toho může přizpůsobit (např. na mobilu je rychlejší).

/**
 * Hraje se prstem? (mobil, tablet). Ptáme se prohlížeče na hlavní ovládání:
 * „coarse“ = hrubé, tedy prst; myš a touchpad jsou „fine“.
 * Notebook s dotykovou obrazovkou a myší se proto počítá jako myš.
 */
export function hrajeSePrstem(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}
