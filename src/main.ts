// Vstup do hry: nastavení Phaseru a spuštění první obrazovky.
import * as Phaser from "phaser";
import { NAVRH } from "./obrazovka";
import { Hrnec } from "./sceny/Hrnec";
import { Uvod } from "./sceny/Uvod";
import { Chnap } from "./sceny/Chnap";
import { Housenka } from "./sceny/Housenka";
import { Aha } from "./sceny/Aha";
import { Cink } from "./sceny/Cink";
import { Krup } from "./sceny/Krup";
import { Fakt } from "./sceny/Fakt";
import { Sust } from "./sceny/Sust";
import { Halo } from "./sceny/Halo";
import { BARVY, PISMA } from "./styl";

// Nastavení hry. Obsah je navržený na 720 × 960 (na výšku, jako mobil). Phaser ho zvětší
// nebo zmenší, aby se celý vešel do okna, a zbytek okna vyplní okolím (EXPAND), viz obrazovka.ts.
const nastaveni: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,            // WebGL, a když nejde, tak Canvas
  parent: "hra",                // do <div id="hra"> v index.html
  width: NAVRH.sirka,
  height: NAVRH.vyska,
  backgroundColor: BARVY.papir,
  scale: {
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [Uvod, Hrnec, Chnap, Housenka, Aha, Cink, Krup, Fakt, Sust, Halo],   // seznam obrazovek; první v seznamu se spustí sama
};

// Písma z Google Fonts se načítají chvilku. Počkáme na ně, jinak by Phaser
// napsal první texty náhradním písmem.
// Ukázkový text s českými písmeny je nutný: prohlížeč stahuje sadu znaků
// s háčky a čárkami (latin-ext) zvlášť a jen když ji potřebuje. Hra kreslí
// na plátno, kde ji prohlížeč sám nepozná.
const UKAZKA_ZNAKU = "AaŽžŠšČčŘřĚěŮůÁáÍíÉéÝýÚúŤťĎďŇň";

async function spust() {
  try {
    await Promise.all([
      document.fonts.load(`900 40px "${PISMA.nadpis}"`, UKAZKA_ZNAKU),
      document.fonts.load(`italic 700 28px "${PISMA.nadpis}"`, UKAZKA_ZNAKU),
      document.fonts.load(`700 20px "${PISMA.text}"`, UKAZKA_ZNAKU),
      document.fonts.load(`40px "${PISMA.komiks}"`, UKAZKA_ZNAKU),
    ]);
  } catch { /* bez internetu hra pojede s náhradním písmem */ }
  const hra = new Phaser.Game(nastaveni);
  // Jen při vývoji (npm run dev): hra je dostupná v konzoli prohlížeče jako `hra`,
  // aby šlo v testech přeskočit na určitou situaci. Do hotové hry se to nedostane.
  if (import.meta.env.DEV) Object.assign(window, { hra });
}

spust();
