// Minihra Chňap!: Tečka stojí dole a vyhazuje suroviny do vzduchu. Ovoce z receptu
// chytáš, než spadne na zem; zkažené a nepatřící necháš spadnout.
// Na mobilu se na letící surovinu ťuká (letí pak do misky), na počítači se chytá
// do misky, kterou posouváš myší nebo šipkami – myší se na letící věci kliká špatně.
// Pravidla a čísla obtížnosti jsou v src/chnap/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { NAVRH, PRESAH, STRED, vycentrujKameru } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin, type Surovina } from "../suroviny";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { ukazBody, ukazCitoslovce, ukazVelkyNapis } from "../ui/efekty";
import { ukazKonecKola } from "../ui/konecKola";
import { navodUzVidel, ukazNavod, type Navod } from "../ui/navod";
import { vytvorObrazekSuroviny } from "../ui/obrazekSuroviny";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorObrazekSrdce, vytvorSrdicka, type Srdicka } from "../ui/srdicka";
import { vytvorTlacitko } from "../ui/tlacitko";
import {
  HODNOTY, KoloChnap, OVOCNY_SALAT, hody, intervalHodu, posunLet, rychlostLetu,
  type DruhChyby, type Hod, type Vysledek,
} from "../chnap/pravidla";
import { hrajeSePrstem } from "../zarizeni";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const OKRAJ = 40;
const LISTA_Y = 44;
const BODY_Y = 98;
const RECEPT = { y: 172, sirka: 640, vyska: 100, rozestup: 150 };
const PODLAHA_Y = 885;
const TECKA = { y: 812, velikost: 150, odhodNadHlavou: 50 };
// Miska: na mobilu stojí vlevo a chycené ovoce do ní přiletí;
// na počítači ji hráč posouvá myší nebo šipkami a ovoce do ní padá
const MISKA = { x: 110, y: 850, sirka: 170, hloubka: 70 };
const MISKA_V_RUCE = { y: 790, dosah: 95, rychlostKlavesnici: 900 };   // dosah = půl šířky, kam ještě chytí (px)
const BUBLINA = { y: 735, sirka: 270 };
// Kde stojí Tečka a její bublina. U misky stojí v levém rohu a hází doprava, ať jí miska nezakrývá.
const ROZLOZENI = {
  tuknuti: { teckaX: STRED.x, bublinaX: 565 },
  miska: { teckaX: 95, bublinaX: 330 },
} as const;
const STENY = { vlevo: 50, vpravo: NAVRH.sirka - 50 };   // suroviny se od okrajů odrazí
const VELIKOST_SUROVINY = 0.9;
const DOSAH_TUKNUTI = 75;                               // jak daleko od středu suroviny ještě ťuknutí platí (px)
const OTACENI = 220;                                    // stupně za sekundu
const ZRYCHLENI_V_SEKUNDACH = [35, 65];                 // kdy se ukáže nápis „rychleji!“
const DOBA_BUBLINY = 2600;
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };           // terakota pro červený záblesk
const KLIC_NAVODU = "hra-chnap-navod-videno";

type TextyChnap = Texty["chnap"];

/** Surovina, která právě letí vzduchem */
interface LeticiSurovina {
  obrazek: Phaser.GameObjects.Container;
  surovina: Surovina;
  zkazena: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export class Chnap extends Phaser.Scene {
  private t!: TextyChnap;
  private kolo!: KoloChnap;
  private srdicka!: Srdicka;
  private letici: LeticiSurovina[] = [];
  private cekajiciHody: Hod[] = [];
  private skonceno = false;
  /** Na mobilu a tabletu je hra svižnější (prstem se ťuká rychleji než myší) */
  private prstem = false;
  /** Prstem se ťuká na letící suroviny, na počítači se chytá do misky (myš nebo šipky) */
  private ovladani: "tuknuti" | "miska" = "tuknuti";
  private cilMisky = STRED.x;
  private sipky?: Phaser.Types.Input.Keyboard.CursorKeys;
  /** Hra běží (ne když je otevřený návod) */
  private bezi = false;

  // čas
  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  private doDalsihoHodu = 0;
  private zrychleniUkazano = new Set<number>();
  private zkazenaUkazana = false;

  // texty a postavy
  private textCasu!: Phaser.GameObjects.Text;
  private textBodu!: Phaser.GameObjects.Text;
  private textyReceptu = new Map<Surovina, Phaser.GameObjects.Text>();
  private tecka!: Phaser.GameObjects.Image;
  private miska!: Phaser.GameObjects.Container;
  private bublina?: Phaser.GameObjects.Container;
  private schovaniBubliny?: Phaser.Time.TimerEvent;
  private navratNalady?: Phaser.Time.TimerEvent;

  constructor() {
    super("Chnap");
  }

  preload() {
    nactiTecku(this, NALADY, TECKA.velikost);
    nactiObrazkySurovin(this, 96);
  }

  create() {
    this.t = texty(nactiJazyk()).chnap;
    this.kolo = new KoloChnap(OVOCNY_SALAT);
    this.letici = [];
    this.cekajiciHody = [];
    this.skonceno = false;
    this.prstem = hrajeSePrstem();
    this.ovladani = this.prstem ? "tuknuti" : "miska";
    this.cilMisky = STRED.x;
    this.bezi = false;
    this.uplynuloMs = 0;
    this.zbyvaSekund = HODNOTY.delkaKola;
    this.doDalsihoHodu = 600;
    this.zrychleniUkazano.clear();
    this.zkazenaUkazana = false;
    this.textyReceptu.clear();

    vycentrujKameru(this, "nahore");
    this.vytvorPodlahu();
    this.vytvorListu();
    this.vytvorRecept();
    this.vytvorMisku();
    this.vytvorTecku();
    this.rekni(this.ovladani === "miska" ? this.t.startMiska : this.t.start, "ahoj");

    if (this.ovladani === "tuknuti") {
      // ťuknutí kamkoli: chytí se surovina, která je nejblíž (velká dotyková plocha i pro prst)
      this.input.on(Phaser.Input.Events.POINTER_DOWN, (ukazatel: Phaser.Input.Pointer) => this.tuknuti(ukazatel));
    } else {
      // miska jede za myší; šipky ←/→ fungují taky (hra jde hrát jen klávesnicí)
      this.input.on(Phaser.Input.Events.POINTER_MOVE, (ukazatel: Phaser.Input.Pointer) => { this.cilMisky = ukazatel.worldX; });
      this.sipky = this.input.keyboard?.createCursorKeys();
    }

    // návod se sám ukáže jen napoprvé; jinak se hraje hned
    if (navodUzVidel(KLIC_NAVODU)) this.bezi = true;
    else this.otevriNavod();
  }

  /** Phaser volá každý snímek (asi 60× za sekundu); `delta` = ms od minulého snímku */
  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    this.uplynuloMs += delta;
    const uplynulo = this.uplynuloMs / 1000;

    if (this.ovladani === "miska") this.posunMisku(delta / 1000);
    this.hazej(delta, uplynulo);
    this.posunLetici(delta / 1000, uplynulo);
    this.hlidejCas(uplynulo);
  }

  /** Návod přes hru; čas a hody mezitím stojí */
  private otevriNavod() {
    if (this.skonceno) return;
    this.bezi = false;
    ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  /** Kroky návodu z textů, ke každému obrázek */
  private navod(): Navod {
    const { nadpis, zacit } = this.t.navod;
    const kroky = this.ovladani === "miska" ? this.t.navod.krokyMiska : this.t.navod.kroky;
    const obrazky = [
      () => this.add.image(0, 0, klicSuroviny("jahoda")),
      () => vytvorObrazekSuroviny(this, 0, 0, "banan", true),
      () => this.add.image(0, 0, klicTecky("slavi", TECKA.velikost)).setScale(0.7),
      () => vytvorObrazekSrdce(this),
    ];
    return { klicUlozeni: KLIC_NAVODU, nadpis, zacit, kroky: kroky.map((text, i) => ({ text, obrazek: obrazky[i] })) };
  }

  // ——— Stavba obrazovky ———

  /** Kuchyňská podlaha – sahá přes okraje návrhu až k okrajům okna */
  private vytvorPodlahu() {
    const sirka = NAVRH.sirka + 2 * PRESAH;
    const vyska = NAVRH.vyska - PODLAHA_Y + PRESAH;
    this.add.rectangle(STRED.x, PODLAHA_Y + vyska / 2, sirka, vyska, BARVY.mata);
    this.add.rectangle(STRED.x, PODLAHA_Y, sirka, 8, BARVY.inkoust);
  }

  /** Horní lišta: zpět, návod, odpočet, srdíčka; pod ní body */
  private vytvorListu() {
    const bileTlacitko = { barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust, vyska: 50 };
    vytvorTlacitko(this, 100, LISTA_Y, this.t.zpet, () => this.scene.start("Uvod"), { ...bileTlacitko, sirka: 140 });
    vytvorTlacitko(this, 216, LISTA_Y, this.t.navod.otevrit, () => { if (this.bezi) this.otevriNavod(); },
      { ...bileTlacitko, sirka: 56 });
    this.textCasu = this.add.text(NAVRH.sirka / 2, LISTA_Y, "", {
      fontFamily: PISMA.komiks, fontSize: "52px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0.5);
    this.srdicka = vytvorSrdicka(this, NAVRH.sirka - OKRAJ, LISTA_Y, HODNOTY.zivoty);
    this.textBodu = this.add.text(OKRAJ, BODY_Y, "", {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0, 0.5);
    this.obnovListu();
  }

  /** Karta s receptem: co a kolikrát má přijít do misky */
  private vytvorRecept() {
    const stred = NAVRH.sirka / 2;
    const { y, sirka, vyska, rozestup } = RECEPT;
    this.add.rectangle(stred + 6, y + 6, sirka, vyska, BARVY.inkoust).setRounded(16);
    this.add.rectangle(stred, y, sirka, vyska, BARVY.bila).setRounded(16).setStrokeStyle(4, BARVY.inkoust);
    this.add.text(stred, y - 28, this.t.recept, {
      fontFamily: PISMA.komiks, fontSize: "26px", color: BARVY_TEXTU.zelena, letterSpacing: 1,
    }).setOrigin(0.5);

    const suroviny = this.kolo.suroviny();
    suroviny.forEach((surovina, i) => {
      const x = stred + (i - (suroviny.length - 1) / 2) * rozestup;
      this.add.image(x - 32, y + 16, klicSuroviny(surovina)).setScale(0.5);
      const pocet = this.add.text(x + 4, y + 16, "", {
        fontFamily: PISMA.text, fontStyle: "700", fontSize: "26px", color: BARVY_TEXTU.inkoust,
      }).setOrigin(0, 0.5);
      this.textyReceptu.set(surovina, pocet);
    });
    this.obnovRecept();
  }

  /** Miska na salát: na mobilu stojí vlevo dole, na počítači ji hráč drží před Tečkou */
  private vytvorMisku() {
    const { sirka, hloubka } = MISKA;
    const telo = this.add.arc(0, 0, sirka / 2, 0, 180, false, BARVY.horcice).setStrokeStyle(5, BARVY.inkoust);
    telo.setScale(1, (hloubka * 2) / sirka);
    const okraj = this.add.ellipse(0, 0, sirka, 26, BARVY.bila).setStrokeStyle(5, BARVY.inkoust);
    const vRuce = this.ovladani === "miska";
    this.miska = this.add.container(vRuce ? STRED.x : MISKA.x, vRuce ? MISKA_V_RUCE.y : MISKA.y, [telo, okraj])
      .setDepth(vRuce ? 6 : 4);
  }

  /** Miska jede za myší (plynule, ne skokem) nebo ji posouvají šipky */
  private posunMisku(sekund: number) {
    const smer = (this.sipky?.right.isDown ? 1 : 0) - (this.sipky?.left.isDown ? 1 : 0);
    if (smer !== 0) {
      // šipky: stálou rychlostí; myš pak pokračuje odsud
      this.miska.x = Phaser.Math.Clamp(this.miska.x + smer * MISKA_V_RUCE.rychlostKlavesnici * sekund, STENY.vlevo, STENY.vpravo);
      this.cilMisky = this.miska.x;
      return;
    }
    this.cilMisky = Phaser.Math.Clamp(this.cilMisky, STENY.vlevo, STENY.vpravo);
    this.miska.x = Phaser.Math.Linear(this.miska.x, this.cilMisky, Math.min(1, sekund * 20));
  }

  /** Tečka stojí uprostřed na podlaze a hází */
  private vytvorTecku() {
    this.tecka = this.add.image(ROZLOZENI[this.ovladani].teckaX, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(3);
  }

  private obnovListu() {
    this.textCasu.setText(doplnText(this.t.cas, { cas: this.zbyvaSekund }));
    this.textCasu.setColor(this.zbyvaSekund <= 10 ? BARVY_TEXTU.terakota : BARVY_TEXTU.inkoust);
    this.textBodu.setText(doplnText(this.t.body, { body: this.kolo.body }));
  }

  private obnovRecept() {
    for (const [surovina, text] of this.textyReceptu) {
      text.setText(`${this.kolo.mame(surovina)}/${this.kolo.recept[surovina] ?? 0}`);
      text.setColor(this.kolo.zbyva(surovina) === 0 ? BARVY_TEXTU.zelena : BARVY_TEXTU.inkoust);
    }
  }

  // ——— Co se děje každý snímek ———

  /** Co chvíli Tečka hodí jednu nebo dvě suroviny (druhou o chvilku později); ke konci častěji */
  private hazej(delta: number, uplynulo: number) {
    // hody, které čekají na vyhození (druhá surovina z dvojice)
    for (const cekajici of [...this.cekajiciHody]) {
      cekajici.zpozdeniMs -= delta;
      if (cekajici.zpozdeniMs <= 0) {
        this.cekajiciHody = this.cekajiciHody.filter((h) => h !== cekajici);
        this.vyhod(cekajici);
      }
    }

    this.doDalsihoHodu -= delta;
    if (this.doDalsihoHodu > 0) return;
    this.doDalsihoHodu = intervalHodu(uplynulo, this.prstem);

    // u misky stojí Tečka v levém rohu, a proto hází jen doprava
    const smer = this.ovladani === "miska" ? "doprava" : "obe";
    for (const hod of hody(this.kolo, uplynulo, smer)) {
      if (hod.zpozdeniMs > 0) this.cekajiciHody.push(hod);
      else this.vyhod(hod);
    }
  }

  /** Tečka vyhodí jednu surovinu */
  private vyhod(hod: Hod) {
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: this.tecka, scaleY: 0.88, duration: 90, yoyo: true, ease: "Quad.out" });
    }
    const odhod = { x: this.tecka.x, y: TECKA.y - TECKA.odhodNadHlavou };
    const obrazek = vytvorObrazekSuroviny(this, odhod.x, odhod.y, hod.surovina, hod.zkazena)
      .setScale(VELIKOST_SUROVINY).setDepth(5);
    this.letici.push({ obrazek, surovina: hod.surovina, zkazena: hod.zkazena, x: odhod.x, y: odhod.y, vx: hod.vx, vy: hod.vy });

    if (hod.zkazena && !this.zkazenaUkazana) {
      this.zkazenaUkazana = true;
      this.rekni(this.t.varovaniZkazene, "jejda");
    }
  }

  /** Posune všechno, co letí; od stěn se odrazí, do misky spadne, na podlaze dopadne */
  private posunLetici(sekund: number, uplynulo: number) {
    const cas = sekund * rychlostLetu(uplynulo, this.prstem);
    for (const polozka of [...this.letici]) {
      const predtimY = polozka.y;
      posunLet(polozka, cas);
      if (this.padaDoMisky(polozka, predtimY)) { this.chyt(polozka); continue; }
      if (polozka.x < STENY.vlevo || polozka.x > STENY.vpravo) {
        polozka.x = Phaser.Math.Clamp(polozka.x, STENY.vlevo, STENY.vpravo);
        polozka.vx = -polozka.vx;
      }
      polozka.obrazek.setPosition(polozka.x, polozka.y);
      polozka.obrazek.angle += OTACENI * cas * Math.sign(polozka.vx || 1);
      if (polozka.vy > 0 && polozka.y >= PODLAHA_Y - 30) this.dopad(polozka);
    }
  }

  /** Na počítači: surovina právě padá přes okraj misky (shora dolů) a miska je pod ní */
  private padaDoMisky(polozka: LeticiSurovina, predtimY: number): boolean {
    if (this.ovladani !== "miska" || polozka.vy <= 0) return false;
    const prekrocilaOkraj = predtimY < MISKA_V_RUCE.y && polozka.y >= MISKA_V_RUCE.y;
    return prekrocilaOkraj && Math.abs(polozka.x - this.miska.x) <= MISKA_V_RUCE.dosah;
  }

  /** Odpočet celých sekund; posledních 10 s tepe; občas „rychleji!“ */
  private hlidejCas(uplynulo: number) {
    const zbyva = Math.max(0, Math.ceil(HODNOTY.delkaKola - uplynulo));
    if (zbyva !== this.zbyvaSekund) {
      this.zbyvaSekund = zbyva;
      this.obnovListu();
      if (zbyva <= 10 && !chceOmezitPohyb()) {
        this.tweens.add({ targets: this.textCasu, scale: { from: 1.4, to: 1 }, duration: 300, ease: "Quad.out" });
      }
    }
    for (const sekunda of ZRYCHLENI_V_SEKUNDACH) {
      if (uplynulo >= sekunda && !this.zrychleniUkazano.has(sekunda)) {
        this.zrychleniUkazano.add(sekunda);
        ukazVelkyNapis(this, STRED.y, this.t.zrychluje, BARVY_TEXTU.terakota);
      }
    }
    if (zbyva === 0) this.skonci();
  }

  // ——— Hra ———

  /** Ťuknutí: chytí nejbližší letící surovinu, pokud je dost blízko */
  private tuknuti(ukazatel: Phaser.Input.Pointer) {
    if (this.skonceno || !this.bezi) return;
    let nejblizsi: LeticiSurovina | null = null;
    let nejmensi: number = DOSAH_TUKNUTI;
    for (const polozka of this.letici) {
      const vzdalenost = Phaser.Math.Distance.Between(ukazatel.worldX, ukazatel.worldY, polozka.x, polozka.y);
      if (vzdalenost <= nejmensi) { nejblizsi = polozka; nejmensi = vzdalenost; }
    }
    if (nejblizsi) this.chyt(nejblizsi);
  }

  private odeber(polozka: LeticiSurovina) {
    this.letici = this.letici.filter((p) => p !== polozka);
  }

  /** Hráč chytil surovinu: pravidla řeknou, jestli dobře; dobrá letí do misky */
  private chyt(polozka: LeticiSurovina) {
    this.odeber(polozka);
    const bodyPred = this.kolo.body;
    const vysledek = this.kolo.chyt(polozka.surovina, polozka.zkazena);
    const { obrazek } = polozka;

    if (vysledek === "spravne") {
      ukazCitoslovce(this, polozka.x, polozka.y - 60, Phaser.Utils.Array.GetRandom(this.t.citoslovce));
      this.tweens.add({
        targets: obrazek, x: this.miska.x, y: this.miska.y - 20, scale: 0.4, angle: 0, duration: chceOmezitPohyb() ? 1 : 320, ease: "Quad.in",
        onComplete: () => { obrazek.destroy(); this.zhoupniMisku(); },
      });
    } else {
      // špatně chycená surovina „pukne“ a zmizí
      this.tweens.add({ targets: obrazek, scale: 1.4, alpha: 0, duration: chceOmezitPohyb() ? 1 : 220, onComplete: () => obrazek.destroy() });
    }

    this.zareaguj(vysledek, this.kolo.body - bodyPred, polozka);
    this.obnovListu();
    this.obnovRecept();
    if (this.kolo.hotovo) this.skonci();
  }

  /** Surovina dopadla na podlahu; vadí jen ta, kterou recept ještě potřebuje */
  private dopad(polozka: LeticiSurovina) {
    this.odeber(polozka);
    const { obrazek } = polozka;
    this.tweens.add({
      targets: obrazek, y: PODLAHA_Y - 10, scaleY: 0.5, alpha: 0, duration: chceOmezitPohyb() ? 1 : 260,
      onComplete: () => obrazek.destroy(),
    });
    if (!this.kolo.spadla(polozka.surovina, polozka.zkazena)) return;
    ukazCitoslovce(this, polozka.x, PODLAHA_Y - 50, this.t.dopad, BARVY.ruzova);
    this.ukazChybu(this.t.spadlo, polozka.x, PODLAHA_Y - 90);
  }

  private zareaguj(vysledek: Vysledek, body: number, polozka: LeticiSurovina) {
    if (vysledek !== "spravne") {
      this.ukazChybu(this.t[vysledek], polozka.x, polozka.y - 50);   // pravidla chybu už započítala
      return;
    }
    this.nalada("radost");
    if (this.kolo.kombo >= HODNOTY.komboOd) {
      ukazVelkyNapis(this, STRED.y + 80, doplnText(this.t.kombo, { kombo: this.kolo.kombo }));
    } else if (Math.random() < 0.3) {
      this.rekni(Phaser.Utils.Array.GetRandom(this.t.spravne), "radost");
    }
    ukazBody(this, polozka.x, polozka.y - 50, body);
  }

  /** Ukáže chybu, kterou už započítala pravidla: srdíčko pukne, záblesk, třesení, Tečka „jejda“ */
  private ukazChybu(hlaska: string, x: number, y: number) {
    this.srdicka.nastav(this.kolo.zivoty);
    this.obnovListu();
    this.rekni(hlaska, "jejda");
    ukazBody(this, x, y, HODNOTY.bodyChyba);
    if (!chceOmezitPohyb()) {
      this.cameras.main.shake(260, 0.012);
      this.cameras.main.flash(180, BARVA_CHYBY.r, BARVA_CHYBY.g, BARVA_CHYBY.b);
    }
    if (this.kolo.prohra) this.skonci();
  }

  private zhoupniMisku() {
    if (chceOmezitPohyb()) return;
    this.tweens.add({ targets: this.miska, angle: { from: -8, to: 0 }, scaleY: { from: 0.9, to: 1 }, duration: 240, ease: "Back.out" });
  }

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;
    this.letici.forEach((polozka) => polozka.obrazek.destroy());
    this.letici = [];

    if (this.kolo.hotovo) this.kolo.pripoctiBonus(this.zbyvaSekund);
    const hvezdy = this.kolo.hvezdy(this.zbyvaSekund);
    this.obnovListu();
    this.navratNalady?.remove();
    this.tecka.setTexture(klicTecky(hvezdy > 0 ? "slavi" : "jejda", TECKA.velikost));

    let nadpis = this.t.konecCas;
    if (this.kolo.hotovo) nadpis = this.t.konecHotovo;
    else if (this.kolo.prohra) nadpis = this.t.konecZivoty;

    this.time.delayedCall(800, () => ukazKonecKola(this, {
      nadpis,
      hodnoceni: this.t.konecHvezdy[hvezdy],
      souhrn: doplnText(this.t.konecSouhrn, { body: this.kolo.body, chyby: this.kolo.chyby }),
      coSePokazilo: this.coSePokazilo(),
      tip: this.tipNaPriste(),
      hvezdy,
      popisZnovu: this.t.znovu,
      popisMenu: this.t.menu,
      poZnovu: () => this.scene.restart(),
      poMenu: () => this.scene.start("Uvod"),
    }));
  }

  /** „Co se pokazilo: 2× spadlo na zem · 1× zkažená“ (prázdné, když nic) */
  private coSePokazilo(): string {
    const druhy = Object.entries(this.kolo.chybyPodleDruhu) as [DruhChyby, number][];
    const seznam = druhy.filter(([, pocet]) => pocet > 0)
      .map(([druh, pocet]) => doplnText(this.t.druhyChyb[druh], { n: pocet }))
      .join(" · ");
    return seznam ? doplnText(this.t.konecCoSePokazilo, { seznam }) : "";
  }

  /** Rada podle nejčastější chyby; když nebyla chyba a salát není hotový, došel čas */
  private tipNaPriste(): string {
    const chyba = this.kolo.nejcastejsiChyba();
    if (chyba === "spadlo" && this.ovladani === "miska") return this.t.tipy.spadloMiska;
    if (chyba) return this.t.tipy[chyba];
    return this.kolo.hotovo ? "" : this.t.tipy.cas;
  }

  // ——— Tečka mluví ———

  /** Tečka se na chvilku zatváří a pak se vrátí do klidu */
  private nalada(nalada: Nalada) {
    this.tecka.setTexture(klicTecky(nalada, TECKA.velikost));
    this.navratNalady?.remove();
    this.navratNalady = this.time.delayedCall(900, () => {
      if (!this.skonceno) this.tecka.setTexture(klicTecky("ahoj", TECKA.velikost));
    });
  }

  /** Bublina vedle Tečky; po chvíli sama zmizí, ať nepřekáží v letu */
  private rekni(text: string, nalada: Nalada) {
    this.nalada(nalada);
    this.bublina?.destroy();
    this.schovaniBubliny?.remove();
    const ocasek = { x: this.tecka.x + 55, y: TECKA.y - 20 };
    const bublina = vytvorBublinu(this, ROZLOZENI[this.ovladani].bublinaX, BUBLINA.y, text, ocasek, BUBLINA.sirka).setDepth(2);
    this.bublina = bublina;
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
    }
    this.schovaniBubliny = this.time.delayedCall(DOBA_BUBLINY, () => bublina.destroy());
  }
}
