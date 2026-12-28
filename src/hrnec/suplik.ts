// Šuplík (skříňka) v kuchyňské lince: dvířka se otevřou, vykoukne surovina,
// a když na ni hráč neťukne, schová se a dvířka se zavřou.
// Zkažená surovina vykoukne rovnou zkažená – hnědá, nakloněná, stoupá z ní smrad
// (pozná se i bez rozlišování barev).
import * as Phaser from "phaser";
import { BARVY } from "../styl";
import { klicSuroviny, type Surovina } from "../suroviny";
import { chceOmezitPohyb } from "../ui/pristupnost";

export const BARVA_ZKAZENI = 0x8a7a4a;   // zahnědnutí (násobí barvy obrázku)
const BARVA_SMRADU = 0x5e7769;
const BARVA_DVIREK = 0xc9a06a;
const BARVA_VNITRKU = 0x3a332b;
const OBRYS = 4;
const OTEVRENA_DVIRKA = 0.14;            // jak úzká jsou dvířka po otevření (vytočená do strany)
const DOBA_DVIREK = 120;                 // ms otevření / zavření

export interface Suplik {
  /** Je otevřený, nebo se právě otvírá/zavírá */
  readonly obsazeny: () => boolean;
  /**
   * Otevře šuplík a ukáže surovinu na `dobaMs`. Když na ni hráč ťukne, zavolá `poTuknuti`
   * s obrázkem suroviny (šuplík ho pustí – scéna ho pošle do hrnce a pak zničí).
   */
  otevri: (surovina: Surovina, zkazena: boolean, dobaMs: number, poTuknuti: (obrazek: Phaser.GameObjects.Container) => void) => void;
  /** Zavře šuplík hned (konec hry) */
  zavri: () => void;
}

export function vytvorSuplik(scena: Phaser.Scene, x: number, y: number, sirka: number, vyska: number): Suplik {
  const klid = chceOmezitPohyb();
  scena.add.rectangle(x, y, sirka, vyska, BARVA_VNITRKU).setStrokeStyle(OBRYS, BARVY.inkoust);

  // dvířka mají pant vlevo: kreslí se od levého okraje a otevírají se zúžením
  const levyOkraj = x - sirka / 2;
  const dvirka = scena.add.container(levyOkraj, y).setDepth(2);
  const deska = scena.add.rectangle(0, 0, sirka, vyska, BARVA_DVIREK).setOrigin(0, 0.5).setStrokeStyle(OBRYS, BARVY.inkoust);
  const vypln = scena.add.rectangle(sirka / 2, 0, sirka - 36, vyska - 36).setStrokeStyle(3, BARVY.inkoust, 0.5);
  const knoflik = scena.add.circle(sirka - 22, 0, 9, BARVY.horcice).setStrokeStyle(3, BARVY.inkoust);
  dvirka.add([deska, vypln, knoflik]);

  // na surovinu jde ťuknout kamkoli do otevřeného šuplíku (velká dotyková plocha)
  const plocha = scena.add.zone(x, y, sirka, vyska).setDepth(3);

  let obsah: Phaser.GameObjects.Container | null = null;
  let schovani: Phaser.Time.TimerEvent | null = null;
  let obsazeny = false;

  const nastavDvirka = (otevrena: boolean, hotovo?: () => void) => {
    const scaleX = otevrena ? OTEVRENA_DVIRKA : 1;
    if (klid) { dvirka.setScale(scaleX, 1); hotovo?.(); return; }
    scena.tweens.add({ targets: dvirka, scaleX, duration: DOBA_DVIREK, ease: "Quad.out", onComplete: hotovo });
  };

  const uvolni = () => {
    schovani?.remove();
    schovani = null;
    plocha.disableInteractive().removeAllListeners();
    const surovina = obsah;
    obsah = null;
    return surovina;
  };

  const zavriDvirka = () => nastavDvirka(false, () => { obsazeny = false; });

  const otevri: Suplik["otevri"] = (surovina, zkazena, dobaMs, poTuknuti) => {
    obsazeny = true;
    obsah = vytvorObrazekSuroviny(scena, x, y + 12, surovina, zkazena).setDepth(1);
    nastavDvirka(true);
    if (!klid) scena.tweens.add({ targets: obsah, y: y - 4, scale: { from: 0.4, to: 1 }, duration: 160, ease: "Back.out" });

    plocha.setInteractive({ useHandCursor: true });
    plocha.once("pointerdown", () => {
      const vyjmuta = uvolni();
      zavriDvirka();
      if (vyjmuta) poTuknuti(vyjmuta.setDepth(5));
    });

    // když hráč neťukne, surovina zapadne zpátky a dvířka se zavřou (bez trestu)
    schovani = scena.time.delayedCall(dobaMs, () => {
      const schovana = uvolni();
      if (!schovana) return;
      scena.tweens.add({
        targets: schovana, y: y + 30, scale: 0.5, alpha: 0, duration: klid ? 1 : 120,
        onComplete: () => { schovana.destroy(); zavriDvirka(); },
      });
    });
  };

  const zavri = () => {
    uvolni()?.destroy();
    zavriDvirka();
  };

  return { obsazeny: () => obsazeny, otevri, zavri };
}

/** Obrázek suroviny; zkažená je hnědá, nakloněná a se smradem (používá i návod) */
export function vytvorObrazekSuroviny(
  scena: Phaser.Scene, x: number, y: number, surovina: Surovina, zkazena: boolean,
): Phaser.GameObjects.Container {
  const obrazek = scena.add.image(0, 0, klicSuroviny(surovina));
  const prvek = scena.add.container(x, y, [obrazek]);
  if (zkazena) {
    obrazek.setTint(BARVA_ZKAZENI).setAngle(-14);
    prvek.add(vytvorSmrad(scena));
  }
  return prvek;
}

/** Tři vlnité čárky nad surovinou, které se třesou */
function vytvorSmrad(scena: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scena.add.graphics().lineStyle(4, BARVA_SMRADU);
  for (const posunX of [-22, 0, 22]) {
    g.beginPath();
    for (let k = 0; k <= 8; k++) {
      const bodX = posunX + Math.sin(k * 1.2) * 5;
      const bodY = -44 - k * 3.5;
      if (k === 0) g.moveTo(bodX, bodY); else g.lineTo(bodX, bodY);
    }
    g.strokePath();
  }
  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: g, x: { from: -3, to: 3 }, duration: 160, yoyo: true, repeat: -1 });
  }
  return g;
}
