// Vzhled hry na jednom místě: barvy a písma Niky's Kitchen (stejné jako web a appka).
// Phaser chce barvy plochy jako číslo 0xRRGGBB a barvy textu jako "#rrggbb".

/** Barvy ploch, obrysů a stínů */
export const BARVY = {
  papir: 0xf4efe2,      // pozadí jako novinový papír
  inkoust: 0x1f1d1a,    // obrysy (kontrast 15 : 1 na papíře)
  zelena: 0x3d5233,     // hlavní barva značky
  terakota: 0xa24e33,   // hlavní tlačítko
  terakotaHover: 0x87402a,
  horcice: 0xe9b949,    // komiksová žlutá
  ruzova: 0xf3d0c8,     // komiksová růžová
  mata: 0xd3e3c9,       // komiksová mátová
  drevo: 0xe6c08f,      // kuchyňská linka
  vanilka: 0xf6e3b0,    // světle žlutá (příloha na talíři v Křup!)
  bila: 0xffffff,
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

