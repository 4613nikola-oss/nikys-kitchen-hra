// Minihra Hrnec: suroviny z police přetáhni (nebo ťukni) do hrnce podle receptu, než dojde čas.
// Pravidla a body počítá src/hrnec/pravidla.ts, tady je jen to, co je vidět a na co se kliká.
import * as Phaser from "phaser";
import { ukazKonecKola } from "../hrnec/konecKola";
import { vytvorHrnec, type Hrnec as KresbaHrnce } from "../hrnec/kresbaHrnce";
import { vytvorPolozku, type PolozkaNaPolici } from "../hrnec/polozkaNaPolici";
import { HODNOTY, KoloHrnce, ZELENINOVA_POLEVKA, dalsiNaPolici, type Vysledek } from "../hrnec/pravidla";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin, type Surovina } from "../suroviny";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorTlacitko } from "../ui/tlacitko";

// Rozvržení obrazovky (720 × 960)
const LISTA_Y = 44;
const RECEPT = { y: 165, sirka: 640, vyska: 120, rozestup: 200 };
const HRNEC = { x: 360, y: 560 };
const TECKA = { x: 590, y: 378, velikost: 150, odStreduKHlave: 78 };
const BUBLINA = { x: 330, y: 300, sirka: 300 };
const NAPOVEDA_Y = 735;
const POLICE = { y: 905, polozkyY: 838, sloupce: [120, 280, 440, 600] };
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi"];

type TextyHrnce = Texty["hrnec"];

/** Odpočet, po kterém surovina z police sama zmizí (uložený u položky v naplanujZmizeni) */
function odpocetZmizeni(objekt: Phaser.GameObjects.GameObject): Phaser.Time.TimerEvent {
  return objekt.getData("odpocet") as Phaser.Time.TimerEvent;
}

export class Hrnec extends Phaser.Scene {
  private t!: TextyHrnce;
  private kolo!: KoloHrnce;
  private hrnec!: KresbaHrnce;
  private zbyvaSekund = 0;
  private skonceno = false;
  private casovac?: Phaser.Time.TimerEvent;
  private police: (PolozkaNaPolici | null)[] = [];
  private textCasu!: Phaser.GameObjects.Text;
  private textBodu!: Phaser.GameObjects.Text;
  private textyReceptu = new Map<Surovina, Phaser.GameObjects.Text>();
  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;

  constructor() {
    super("Hrnec");
  }

  preload() {
    nactiTecku(this, NALADY, TECKA.velikost);
    nactiObrazkySurovin(this, 96);
  }

  create() {
    this.t = texty(nactiJazyk()).hrnec;
    this.kolo = new KoloHrnce(ZELENINOVA_POLEVKA);
    this.zbyvaSekund = HODNOTY.delkaKola;
    this.skonceno = false;
    this.police = [];
    this.textyReceptu.clear();

    this.vytvorListu();
    this.vytvorRecept();
    this.hrnec = vytvorHrnec(this, HRNEC.x, HRNEC.y);
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost));
    this.add.text(this.scale.width / 2, NAPOVEDA_Y, this.t.napoveda, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "20px", color: BARVY_TEXTU.tlumeny,
    }).setOrigin(0.5);
    this.vytvorPolici();
    this.nastavOvladani();

    this.rekni(this.t.start, "ahoj");
    this.casovac = this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tikni() });
  }

  // ——— Obrazovka ———

  /** Horní lišta: tlačítko zpět, odpočet a body */
  private vytvorListu() {
    vytvorTlacitko(this, 100, LISTA_Y, this.t.zpet, () => this.scene.start("Uvod"), {
      sirka: 140, vyska: 50, barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust,
    });
    this.textCasu = this.add.text(this.scale.width / 2, LISTA_Y, "", {
      fontFamily: PISMA.komiks, fontSize: "48px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0.5);
    this.textBodu = this.add.text(this.scale.width - 40, LISTA_Y, "", {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(1, 0.5);
    this.obnovListu();
  }

  /** Karta s receptem: co a kolikrát má do hrnce přijít */
  private vytvorRecept() {
    const stred = this.scale.width / 2;
    const { y, sirka, vyska, rozestup } = RECEPT;
    this.add.rectangle(stred + 6, y + 6, sirka, vyska, BARVY.inkoust).setRounded(16);
    this.add.rectangle(stred, y, sirka, vyska, BARVY.bila).setRounded(16).setStrokeStyle(4, BARVY.inkoust);
    this.add.text(stred, y - 36, this.t.recept, {
      fontFamily: PISMA.komiks, fontSize: "28px", color: BARVY_TEXTU.zelena, letterSpacing: 1,
    }).setOrigin(0.5);

    const suroviny = Object.keys(this.kolo.recept) as Surovina[];
    suroviny.forEach((surovina, i) => {
      const x = stred + (i - (suroviny.length - 1) / 2) * rozestup;
      this.add.image(x - 34, y + 18, klicSuroviny(surovina)).setScale(0.6);
      const pocet = this.add.text(x + 12, y + 18, "", {
        fontFamily: PISMA.text, fontStyle: "700", fontSize: "28px", color: BARVY_TEXTU.inkoust,
      }).setOrigin(0, 0.5);
      this.textyReceptu.set(surovina, pocet);
    });
    this.obnovRecept();
  }

  /** Dřevěná police se čtyřmi místy na suroviny */
  private vytvorPolici() {
    const W = this.scale.width;
    this.add.rectangle(W / 2 + 5, POLICE.y + 5, W - 40, 26, BARVY.inkoust).setRounded(8);
    this.add.rectangle(W / 2, POLICE.y, W - 40, 26, 0xc9a06a).setRounded(8).setStrokeStyle(4, BARVY.inkoust);
    POLICE.sloupce.forEach((_, i) => this.dopln(i));
  }

  private obnovListu() {
    this.textCasu.setText(doplnText(this.t.cas, { cas: this.zbyvaSekund }));
    this.textCasu.setColor(this.zbyvaSekund <= 10 ? BARVY_TEXTU.terakota : BARVY_TEXTU.inkoust);
    this.textBodu.setText(doplnText(this.t.body, { body: this.kolo.body }));
  }

  private obnovRecept() {
    for (const [surovina, text] of this.textyReceptu) {
      const potreba = this.kolo.recept[surovina] ?? 0;
      text.setText(`${this.kolo.mame(surovina)}/${potreba}`);
      text.setColor(this.kolo.zbyva(surovina) === 0 ? BARVY_TEXTU.zelena : BARVY_TEXTU.inkoust);
    }
  }

  // ——— Police ———

  /** Na místo `i` dá novou surovinu; po čase sama zmizí a přijde jiná */
  private dopln(i: number) {
    if (this.skonceno) return;
    const uplynulo = HODNOTY.delkaKola - this.zbyvaSekund;
    const { surovina, zkazena } = dalsiNaPolici(this.kolo, uplynulo);
    const polozka = vytvorPolozku(this, POLICE.sloupce[i], POLICE.polozkyY, surovina, zkazena);
    polozka.objekt.setData("polozka", polozka).setData("misto", i);
    this.police[i] = polozka;
    this.naplanujZmizeni(polozka);
  }

  private naplanujZmizeni(polozka: PolozkaNaPolici) {
    const doba = Phaser.Math.Between(HODNOTY.naPolici.od, HODNOTY.naPolici.do);
    const odpocet = this.time.delayedCall(doba, () => {
      const i = polozka.objekt.getData("misto") as number;
      this.odeberZPolice(i);
      this.tweens.add({ targets: polozka.objekt, alpha: 0, scale: 0.5, duration: 200, onComplete: () => polozka.objekt.destroy() });
    });
    polozka.objekt.setData("odpocet", odpocet);
  }

  /** Uvolní místo na polici a po chvilce ho doplní */
  private odeberZPolice(i: number) {
    const polozka = this.police[i];
    if (!polozka) return;
    odpocetZmizeni(polozka.objekt).remove();
    polozka.objekt.disableInteractive();
    this.police[i] = null;
    this.time.delayedCall(HODNOTY.pauzaPredDoplnenim, () => this.dopln(i));
  }

  // ——— Ovládání: tažení i ťuknutí ———

  private nastavOvladani() {
    this.input.dragDistanceThreshold = 8;   // malé zachvění prstu ještě není tažení

    this.input.on("gameobjectdown", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.GameObject) => {
      objekt.setData("tahnuto", false);
    });
    this.input.on("dragstart", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.Container) => {
      objekt.setData("tahnuto", true).setDepth(5);
      odpocetZmizeni(objekt).paused = true;   // co hráč drží v ruce, to nezmizí
    });
    this.input.on("drag", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.Container, x: number, y: number) => {
      objekt.setPosition(x, y);
    });
    this.input.on("dragend", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.Container) => {
      const polozka = objekt.getData("polozka") as PolozkaNaPolici;
      if (this.hrnec.oblastVhozu.contains(objekt.x, objekt.y)) {
        this.vhod(polozka);
      } else {
        // mimo hrnec → vrátí se na polici a odpočet zmizení běží dál
        this.tweens.add({ targets: objekt, x: polozka.domov.x, y: polozka.domov.y, duration: 180, ease: "Quad.out" });
        objekt.setDepth(0);
        odpocetZmizeni(objekt).paused = false;
      }
    });
    this.input.on("gameobjectup", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.GameObject) => {
      const polozka = objekt.getData("polozka") as PolozkaNaPolici | undefined;
      if (polozka && !objekt.getData("tahnuto")) this.vhod(polozka);   // ťuknutí = rovnou do hrnce
    });
  }

  // ——— Hra ———

  /** Surovina letí do hrnce; pravidla řeknou, jestli to bylo dobře */
  private vhod(polozka: PolozkaNaPolici) {
    if (this.skonceno) return;
    this.odeberZPolice(polozka.objekt.getData("misto") as number);

    const vysledek = this.kolo.vhod(polozka.surovina, polozka.zkazena);
    const { hladina } = this.hrnec;
    this.tweens.add({
      targets: polozka.objekt, x: hladina.x, y: hladina.y, scale: 0.4, duration: chceOmezitPohyb() ? 1 : 260, ease: "Quad.in",
      onComplete: () => {
        polozka.objekt.destroy();
        this.hrnec.bublej();
      },
    });

    this.zareaguj(vysledek);
    this.obnovListu();
    this.obnovRecept();
    if (this.kolo.hotovo) this.skonci();
  }

  /** Tečka se zatváří, řekne hlášku a nad hrncem vyskočí body */
  private zareaguj(vysledek: Vysledek) {
    if (vysledek === "spravne") {
      this.rekni(Phaser.Utils.Array.GetRandom(this.t.spravne), "radost");
      this.ukazBody(HODNOTY.bodySpravne);
      return;
    }
    this.rekni(this.t[vysledek], "jejda");
    this.ukazBody(vysledek === "zkazene" ? HODNOTY.bodyZkazene : HODNOTY.bodySpatne);
    if (!chceOmezitPohyb()) this.cameras.main.shake(160, 0.006);
  }

  /** Odpočet po vteřinách; v čase, kdy začnou pasti, Tečka varuje */
  private tikni() {
    this.zbyvaSekund--;
    this.obnovListu();
    if (HODNOTY.delkaKola - this.zbyvaSekund === HODNOTY.pastiOdSekundy) {
      this.rekni(this.t.varovaniZkazene, "jejda");
    }
    if (this.zbyvaSekund <= 0) this.skonci();
  }

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;
    this.casovac?.remove();
    this.police.forEach((polozka) => polozka?.objekt.disableInteractive());

    if (this.kolo.hotovo) this.kolo.pripoctiBonus(this.zbyvaSekund);
    const hvezdy = this.kolo.hvezdy(this.zbyvaSekund);
    this.obnovListu();
    this.tecka.setTexture(klicTecky(hvezdy > 0 ? "slavi" : "jejda", TECKA.velikost));

    this.time.delayedCall(700, () => ukazKonecKola(this, {
      nadpis: this.kolo.hotovo ? this.t.konecHotovo : this.t.konecCas,
      hodnoceni: this.t.konecHvezdy[hvezdy],
      souhrn: doplnText(this.t.konecSouhrn, { body: this.kolo.body, chyby: this.kolo.chyby }),
      hvezdy,
      popisZnovu: this.t.znovu,
      popisMenu: this.t.menu,
      poZnovu: () => this.scene.restart(),
      poMenu: () => this.scene.start("Uvod"),
    }));
  }

  // ——— Tečka mluví ———

  private rekni(text: string, nalada: Nalada) {
    this.tecka.setTexture(klicTecky(nalada, TECKA.velikost));
    this.bublina?.destroy();
    const nadHlavou = { x: TECKA.x, y: TECKA.y - TECKA.odStreduKHlave };
    this.bublina = vytvorBublinu(this, BUBLINA.x, BUBLINA.y, text, nadHlavou, BUBLINA.sirka).setDepth(3);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: this.bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
    }
  }

  /** „+10“ nebo „−5“ vyletí z hrnce a zmizí */
  private ukazBody(body: number) {
    const kladne = body > 0;
    const text = this.add.text(HRNEC.x, this.hrnec.hladina.y - 30, kladne ? `+${body}` : `−${Math.abs(body)}`, {
      fontFamily: PISMA.komiks, fontSize: "52px", color: kladne ? BARVY_TEXTU.zelena : BARVY_TEXTU.terakota,
      stroke: BARVY_TEXTU.bila, strokeThickness: 8,
    }).setOrigin(0.5).setDepth(4);
    this.tweens.add({ targets: text, y: text.y - 80, alpha: 0, duration: chceOmezitPohyb() ? 900 : 700, onComplete: () => text.destroy() });
  }
}
