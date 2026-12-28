// Životy jako srdíčka. Ztracené srdíčko pukne a zešedne
// (pozná se i tvarem – je prázdné, jen obrys).
import * as Phaser from "phaser";
import { BARVY } from "../styl";
import { chceOmezitPohyb } from "./pristupnost";

const VELIKOST = 20;    // poloměr „bříšek“ srdce
const ROZESTUP = 50;

export interface Srdicka {
  /** Nastaví, kolik srdíček je plných; ubyté pukne */
  nastav: (zivoty: number) => void;
}

export function vytvorSrdicka(scena: Phaser.Scene, pravyOkrajX: number, y: number, pocet: number): Srdicka {
  const srdce = Array.from({ length: pocet }, (_, i) => {
    const g = scena.add.graphics().setPosition(pravyOkrajX - (pocet - 1 - i) * ROZESTUP - VELIKOST, y);
    nakresliSrdce(g, true);
    return g;
  });
  let plnych = pocet;

  const nastav = (zivoty: number) => {
    srdce.forEach((g, i) => {
      const plne = i < zivoty;
      if (!plne && i < plnych && !chceOmezitPohyb()) {
        scena.tweens.add({ targets: g, scale: { from: 1.8, to: 1 }, angle: { from: -25, to: 0 }, duration: 350, ease: "Back.out" });
      }
      nakresliSrdce(g, plne);
    });
    plnych = zivoty;
  };
  return { nastav };
}

/** Velké plné srdce jako obrázek (do návodu) */
export function vytvorObrazekSrdce(scena: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scena.add.graphics().setScale(1.8);
  nakresliSrdce(g, true);
  return g;
}

/** Nakreslí srdce se středem v bodě 0,0 grafiky (plné, nebo jen obrys) */
function nakresliSrdce(g: Phaser.GameObjects.Graphics, plne: boolean) {
  // Dvě „bříška“ = kruhy se středy vlevo a vpravo, které se dotýkají uprostřed,
  // a špička dole. Cesta jde jedním tahem: špička → levé bříško přes vršek →
  // pravé bříško přes vršek → zpátky na špičku. Úhly jsou v radiánech, 0 = vpravo, π/2 = dolů.
  const r = VELIKOST / 2;
  const posunY = -r * 0.6;               // ať je srdce opticky na středu
  const spicka = { x: 0, y: r * 2.2 + posunY };
  g.clear();
  g.fillStyle(plne ? BARVY.terakota : BARVY.papir).lineStyle(4, BARVY.inkoust);
  g.beginPath();
  g.moveTo(spicka.x, spicka.y);
  g.arc(-r, posunY, r, (5 * Math.PI) / 6, 2 * Math.PI, false);
  g.arc(r, posunY, r, Math.PI, 2 * Math.PI + Math.PI / 6, false);
  g.lineTo(spicka.x, spicka.y);
  g.closePath();
  g.fillPath();
  g.strokePath();
}
