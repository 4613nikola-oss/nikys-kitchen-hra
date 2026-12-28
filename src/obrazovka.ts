// Velikost hry a přizpůsobení oknu.
// Všechno se rozmisťuje na „návrh“ 720 × 960 (na výšku, jako mobil). Návrh je vždy celý
// vidět a uprostřed okna. Když je okno širší nebo vyšší, Phaser hru „roztáhne“
// (Phaser.Scale.EXPAND) a je vidět i kus okolo návrhu – nikde nezůstanou prázdné pruhy
// a nic se neořízne. Pozadí (kuchyňská linka, ztmavení) proto kreslíme i přes okraje návrhu.
import * as Phaser from "phaser";

export const NAVRH = { sirka: 720, vyska: 960 } as const;
export const STRED = { x: NAVRH.sirka / 2, y: NAVRH.vyska / 2 } as const;

/** O kolik pozadí přesahuje návrh na každou stranu – víc, než kolik kdy ukáže i velmi široké okno */
export const PRESAH = 1500;

/**
 * Kamera drží návrh vodorovně uprostřed okna, i když se okno zvětší nebo zmenší.
 * Svisle: „stred“ = volné místo nahoře i dole (úvod), „nahore“ = návrh u horního okraje
 * a volné místo jen dole (hra s lištou nahoře a kuchyňskou linkou dole).
 */
export function vycentrujKameru(scena: Phaser.Scene, svisle: "stred" | "nahore" = "stred") {
  const vycentruj = () => {
    const y = svisle === "stred" ? STRED.y : scena.scale.height / 2;
    scena.cameras.main.centerOn(STRED.x, y);
  };
  vycentruj();
  scena.scale.on(Phaser.Scale.Events.RESIZE, vycentruj);
  scena.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scena.scale.off(Phaser.Scale.Events.RESIZE, vycentruj));
}

/** Co je právě vidět, v souřadnicích návrhu (levý a horní okraj můžou být záporné) */
export function viditelnaPlocha(scena: Phaser.Scene): Phaser.Geom.Rectangle {
  const kamera = scena.cameras.main;
  return new Phaser.Geom.Rectangle(kamera.scrollX, kamera.scrollY, kamera.width, kamera.height);
}

/** Obdélník přes celé okno, ať je jakkoli velké (ztmavení pod oknem s návodem nebo výsledkem) */
export function pridejZtmaveni(scena: Phaser.Scene, barva: number, pruhlednost: number) {
  const strana = Math.max(NAVRH.sirka, NAVRH.vyska) + 2 * PRESAH;
  return scena.add.rectangle(STRED.x, STRED.y, strana, strana, barva, pruhlednost);
}
