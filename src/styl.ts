// Vzhled hry na jednom místě: barvy a písma Niky's Kitchen (stejné jako web a appka).
// Phaser chce barvy plochy jako číslo 0xRRGGBB a barvy textu jako "#rrggbb".

/** Barvy ploch, obrysů a stínů */
export const BARVY = {
  papir: 0xf4efe2,      // pozadí jako novinový papír
  inkoust: 0x1f1d1a,    // obrysy (kontrast 15 : 1 na papíře)
  zelena: 0x3d5233,     // hlavní barva značky (bílý text na ní 9,6 : 1)
  zelenaHover: 0x2e3e26,
  terakota: 0xa24e33,   // hlavní tlačítko
  terakotaHover: 0x87402a,
  horcice: 0xe9b949,    // komiksová žlutá
  ruzova: 0xf3d0c8,     // komiksová růžová
  mata: 0xd3e3c9,       // komiksová mátová
  drevo: 0xe6c08f,      // kuchyňská linka
  vanilka: 0xf6e3b0,    // světle žlutá (příloha na talíři v Křup!)
  hlina: 0x9b6b43,      // záhonky v Šust!
  voda: 0x6fa8dc,       // kapka a zalévání (tmavý text na ní 6,6 : 1)
  vodaHover: 0x5a93c8,  // tlačítko u studny po najetí (tmavý text 5,1 : 1)
  listi: 0x6f9a52,      // rostoucí rostlinka
  suche: 0xb39a5a,      // žíznící rostlinka
  bila: 0xffffff,
} as const;

/** Zákazníci v Haló!: různé barvy pleti a vlasů, ať u pultu stojí kdokoli */
export const BARVY_LIDI = {
  kuze: [0xf6d5b8, 0xe8b48e, 0xc68a5e, 0x9a6440, 0x6b4128],
  vlasy: [0x1f1d1a, 0x5b3a24, 0xc9a26b, 0x9a3b22, 0xb8b2a8],
  obleceni: [BARVY.zelena, BARVY.terakota, BARVY.horcice, BARVY.voda, BARVY.mata, BARVY.ruzova],
} as const;

/** Barvy textu (všechny mají na papíře kontrast aspoň 4,5 : 1) */
export const BARVY_TEXTU = {
  inkoust: "#1f1d1a",
  zelena: "#3d5233",
  tlumeny: "#5c544a",
  terakota: "#a24e33",   // chyby a mínusové body (5,4 : 1 na papíře)
  papir: "#f4efe2",      // pozadí textu, který má „přerušit“ linku
  tmavePozadi: "#1f1d1a",
  bila: "#ffffff",
} as const;

/** Písma z Google Fonts (načítají se v index.html) */
export const PISMA = {
  nadpis: "Playfair Display",
  text: "Plus Jakarta Sans",
  komiks: "Bangers",
} as const;

