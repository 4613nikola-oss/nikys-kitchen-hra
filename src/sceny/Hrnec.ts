// Minihra Hrnec: suroviny jedou po pásu, ty je chytáš do hrnce podle receptu.
// Hlídáš srdíčka (chyby), suroviny, které se cestou kazí, a hrnec, který občas
// překypí – pak musíš ťuknout na Tečku, ať ho přiklopí.
// Pravidla a čísla obtížnosti jsou v src/hrnec/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { ukazBody, ukazCitoslovce, ukazVarovani, ukazVelkyNapis } from "../hrnec/efekty";
import { ukazKonecKola } from "../hrnec/konecKola";
import { navodUzVidel, ukazNavod } from "../hrnec/navod";
import { vytvorHrnec, type Hrnec as KresbaHrnce } from "../hrnec/kresbaHrnce";
import { vytvorPolozku, zacniKazit, zkaz, type PolozkaNaPasu } from "../hrnec/polozkaNaPasu";
import {
  HODNOTY, KoloHrnce, ZELENINOVA_POLEVKA, dalsiNaPas, dalsiPrekypeniZa, intervalPasu, rychlostPasu,
  type DruhChyby, type Vysledek,
} from "../hrnec/pravidla";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin, type Surovina } from "../suroviny";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorSrdicka, type Srdicka } from "../ui/srdicka";
import { vytvorTlacitko } from "../ui/tlacitko";

// Rozvržení obrazovky (720 × 960)
const OKRAJ = 40;
const LISTA_Y = 44;
const BODY_Y = 98;
const RECEPT = { y: 185, sirka: 640, vyska: 120, rozestup: 150 };
const HRNEC = { x: 360, y: 560 };
const TECKA = { x: 590, y: 378, velikost: 150, odStreduKHlave: 78 };
const POKLICKA = { x: 360, y: 400 };     // kam Tečka skočí, když přiklápí hrnec
const BUBLINA = { x: 320, y: 318, sirka: 300 };
const NAPOVEDA = { y: 730, zmizeniPo: 8000 };
const PAS = { y: 872, vyska: 56, polozkyY: 800, start: 790, konec: 30, rozestupPruhu: 40 };
const ZRYCHLENI_V_SEKUNDACH = [25, 50];   // kdy se ukáže nápis „pás zrychluje“
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi", "premysli"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };   // terakota pro červený záblesk

type TextyHrnce = Texty["hrnec"];

/** Surovina na pásu, za kolik ms se zkazí (null = nezkazí se) a jestli už se třese */
interface NaPasu {
  polozka: PolozkaNaPasu;
  zkaziSeZa: number | null;
  trese: boolean;
}

export class Hrnec extends Phaser.Scene {
  private t!: TextyHrnce;
  private kolo!: KoloHrnce;
  private hrnec!: KresbaHrnce;
  private srdicka!: Srdicka;
  private skonceno = false;
  /** Hra běží (ne když je otevřený návod) */
  private bezi = false;

  // čas
  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  private doDalsiSuroviny = 0;
  private zrychleniUkazano = new Set<number>();

  // pás
  private pas: NaPasu[] = [];
  private pruhyPasu!: Phaser.GameObjects.Graphics;
  private posunPruhu = 0;
  private kazeniUkazano = false;

  // překypění
  private doPrekypeni = 0;
  private kypi = false;
  private zbyvaNaPoklicku = 0;
  private schovejVarovani?: () => void;

  // texty a postavy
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
    this.skonceno = false;
    this.uplynuloMs = 0;
    this.zbyvaSekund = HODNOTY.delkaKola;
    this.doDalsiSuroviny = 0;
    this.zrychleniUkazano.clear();
    this.pas = [];
    this.kazeniUkazano = false;
    this.doPrekypeni = HODNOTY.prvniPrekypeni * 1000;
    this.kypi = false;
    this.textyReceptu.clear();
    this.bezi = false;

    this.vytvorListu();
    this.vytvorRecept();
    this.hrnec = vytvorHrnec(this, HRNEC.x, HRNEC.y);
    this.vytvorTecku();
    this.vytvorPas();
    this.vytvorNapovedu();
    this.nastavOvladani();
    this.rekni(this.t.start, "ahoj");
    // návod se sám ukáže jen napoprvé; jinak se hraje hned
    if (navodUzVidel()) this.bezi = true;
    else this.otevriNavod();
  }

  /** Návod přes hru; čas, pás i hrnec mezitím stojí */
  private otevriNavod() {
    if (this.skonceno) return;
    this.bezi = false;
    ukazNavod(this, this.t.navod, TECKA.velikost, () => { this.bezi = true; });
  }

  /** Phaser volá každý snímek (asi 60× za sekundu); `delta` = ms od minulého snímku */
  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    this.uplynuloMs += delta;
    const uplynulo = this.uplynuloMs / 1000;

    this.posunPas(delta, uplynulo);
    this.hlidejKazeni(delta);
    this.hlidejPrekypeni(delta);
    this.hlidejCas(uplynulo);
  }

  // ——— Stavba obrazovky ———

  /** Horní lišta: zpět, odpočet, srdíčka; pod ní body */
  private vytvorListu() {
    vytvorTlacitko(this, 100, LISTA_Y, this.t.zpet, () => this.scene.start("Uvod"), {
      sirka: 140, vyska: 50, barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust,
    });
    vytvorTlacitko(this, 216, LISTA_Y, this.t.navod.otevrit, () => { if (this.bezi) this.otevriNavod(); }, {
      sirka: 56, vyska: 50, barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust,
    });
    this.textCasu = this.add.text(this.scale.width / 2, LISTA_Y, "", {
      fontFamily: PISMA.komiks, fontSize: "52px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0.5);
    this.srdicka = vytvorSrdicka(this, this.scale.width - OKRAJ, LISTA_Y, HODNOTY.zivoty);
    this.textBodu = this.add.text(OKRAJ, BODY_Y, "", {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "24px", color: BARVY_TEXTU.inkoust,
    }).setOrigin(0, 0.5);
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

    const suroviny = this.kolo.suroviny();
    suroviny.forEach((surovina, i) => {
      const x = stred + (i - (suroviny.length - 1) / 2) * rozestup;
      this.add.image(x - 32, y + 18, klicSuroviny(surovina)).setScale(0.55);
      const pocet = this.add.text(x + 8, y + 18, "", {
        fontFamily: PISMA.text, fontStyle: "700", fontSize: "26px", color: BARVY_TEXTU.inkoust,
      }).setOrigin(0, 0.5);
      this.textyReceptu.set(surovina, pocet);
    });
    this.obnovRecept();
  }

  /** Tečka sedí na okraji hrnce; ťuknutím ho přiklopí, když kypí */
  private vytvorTecku() {
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(9);
    this.tecka.setInteractive({ useHandCursor: true }).setData("jeTecka", true);
  }

  /** Pás: tmavý pruh s posouvajícími se čárkami a dvěma válečky */
  private vytvorPas() {
    const W = this.scale.width;
    const { y, vyska } = PAS;
    this.add.rectangle(W / 2 + 5, y + 5, W - 40, vyska, BARVY.inkoust).setRounded(28);
    this.add.rectangle(W / 2, y, W - 40, vyska, 0x5c544a).setRounded(28).setStrokeStyle(4, BARVY.inkoust);
    this.pruhyPasu = this.add.graphics().lineStyle(4, BARVY.papir, 0.5);
    for (let x = 80; x <= W - 40; x += PAS.rozestupPruhu) {
      this.pruhyPasu.lineBetween(x, y - vyska / 2 + 10, x - 14, y + vyska / 2 - 10);
    }
    for (const x of [48, W - 48]) {
      this.add.circle(x, y, 20, BARVY.horcice).setStrokeStyle(4, BARVY.inkoust);
    }
  }

  private vytvorNapovedu() {
    const napoveda = this.add.text(this.scale.width / 2, NAPOVEDA.y, this.t.napoveda, {
      fontFamily: PISMA.text, fontStyle: "700", fontSize: "20px", color: BARVY_TEXTU.tlumeny,
      align: "center", wordWrap: { width: 600 },
    }).setOrigin(0.5);
    this.tweens.add({ targets: napoveda, alpha: 0, delay: NAPOVEDA.zmizeniPo, duration: 600 });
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

  /** Posune suroviny a čárky pásu; vypustí novou surovinu; co dojede na konec, spadne */
  private posunPas(delta: number, uplynulo: number) {
    const posun = rychlostPasu(uplynulo) * (delta / 1000);
    this.posunPruhu = (this.posunPruhu + posun) % PAS.rozestupPruhu;
    this.pruhyPasu.setX(-this.posunPruhu);

    for (const { polozka } of [...this.pas]) {
      if (polozka.vRuce || polozka.pryc) continue;
      polozka.objekt.x -= posun;
      if (polozka.objekt.x < PAS.konec) this.spadniZPasu(polozka);
    }

    this.doDalsiSuroviny -= delta;
    if (this.doDalsiSuroviny <= 0) {
      this.vypustSurovinu(uplynulo);
      this.doDalsiSuroviny = intervalPasu(uplynulo);
    }
  }

  private vypustSurovinu(uplynulo: number) {
    const { surovina, zkaziSeZa } = dalsiNaPas(this.kolo, uplynulo);
    const polozka = vytvorPolozku(this, PAS.start, PAS.polozkyY, surovina);
    polozka.objekt.setData("polozka", polozka);
    this.pas.push({ polozka, zkaziSeZa, trese: false });
  }

  private spadniZPasu(polozka: PolozkaNaPasu) {
    this.sundejZPasu(polozka);
    this.tweens.add({
      targets: polozka.objekt, y: polozka.objekt.y + 160, angle: -60, alpha: 0, duration: 400, ease: "Quad.in",
      onComplete: () => polozka.objekt.destroy(),
    });
  }

  /**
   * Odpočítává kažení. Sekundu předem se surovina začne třást, ať to hráč vidí.
   * Co hráč drží v ruce, to se nekazí (bylo by nefér, kdyby zhnědla pod prstem).
   */
  private hlidejKazeni(delta: number) {
    for (const naPasu of this.pas) {
      if (naPasu.zkaziSeZa === null || naPasu.polozka.vRuce) continue;
      naPasu.zkaziSeZa -= delta;
      if (!naPasu.trese && naPasu.zkaziSeZa <= HODNOTY.varovaniPredZkazenim) {
        naPasu.trese = true;
        zacniKazit(this, naPasu.polozka);
      }
      if (naPasu.zkaziSeZa > 0) continue;
      naPasu.zkaziSeZa = null;
      zkaz(this, naPasu.polozka);
      if (!this.kazeniUkazano) {
        this.kazeniUkazano = true;
        this.rekni(this.t.varovaniZkazene, "jejda");
      }
    }
  }

  private hlidejPrekypeni(delta: number) {
    if (!this.kypi) {
      this.doPrekypeni -= delta;
      if (this.doPrekypeni <= 0) this.zacniKypet();
      return;
    }
    this.zbyvaNaPoklicku -= delta;
    if (this.zbyvaNaPoklicku <= 0) this.prekypelo();
  }

  /** Odpočet celých sekund; posledních 10 s tepe; občas „pás zrychluje“ */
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
        ukazVelkyNapis(this, PAS.y - 150, this.t.zrychluje, BARVY_TEXTU.terakota);
      }
    }
    if (zbyva === 0) this.skonci();
  }

  // ——— Překypění a poklička ———

  private zacniKypet() {
    this.kypi = true;
    this.zbyvaNaPoklicku = HODNOTY.casNaPoklicku;
    this.hrnec.zacniKypet();
    this.tecka.setTexture(klicTecky("jejda", TECKA.velikost));
    this.schovejVarovani = ukazVarovani(this, HRNEC.x, HRNEC.y, this.t.prekypi, HODNOTY.casNaPoklicku);
  }

  private prestanKypet() {
    this.kypi = false;
    this.hrnec.prestanKypet();
    this.schovejVarovani?.();
    this.doPrekypeni = dalsiPrekypeniZa() * 1000;
  }

  /** Hráč ťukl na Tečku včas: skočí na hrnec jako poklička */
  private priklopit() {
    this.prestanKypet();
    this.kolo.zachranenoPoklickou();
    this.obnovListu();
    ukazBody(this, POKLICKA.x, POKLICKA.y - 60, HODNOTY.bodyPoklicka);
    this.rekni(this.t.poklicka, "slavi");
    if (chceOmezitPohyb()) return;
    this.tweens.chain({
      targets: this.tecka,
      tweens: [
        { x: POKLICKA.x, y: POKLICKA.y, scale: 1.2, duration: 220, ease: "Quad.out" },
        { scaleY: 0.85, duration: 90, yoyo: true },
        { x: TECKA.x, y: TECKA.y, scale: 1, duration: 300, delay: 350, ease: "Quad.inOut" },
      ],
    });
  }

  private prekypelo() {
    this.prestanKypet();
    ukazCitoslovce(this, HRNEC.x, this.hrnec.hladina.y - 40, "ŠŠŠ!", BARVY.bila);
    this.kolo.chyba("prekypelo");
    this.ukazChybu(this.t.prekypelo);
  }

  // ——— Ovládání: tažení i ťuknutí ———

  private nastavOvladani() {
    this.input.dragDistanceThreshold = 8;   // malé zachvění prstu ještě není tažení

    this.input.on("gameobjectdown", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.GameObject) => {
      objekt.setData("tahnuto", false);
    });
    this.input.on("dragstart", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.Container) => {
      const polozka = objekt.getData("polozka") as PolozkaNaPasu;
      objekt.setData("tahnuto", true).setDepth(5);
      polozka.vRuce = true;
      if (!chceOmezitPohyb()) this.tweens.add({ targets: objekt, scale: 1.15, duration: 100 });
    });
    this.input.on("drag", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.Container, x: number, y: number) => {
      objekt.setPosition(x, y);
    });
    this.input.on("dragend", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.Container) => {
      const polozka = objekt.getData("polozka") as PolozkaNaPasu;
      polozka.vRuce = false;
      objekt.setScale(1).setDepth(0);
      if (this.hrnec.oblastVhozu.contains(objekt.x, objekt.y)) this.vhod(polozka);
      else this.tweens.add({ targets: objekt, y: PAS.polozkyY, duration: 180, ease: "Quad.out" });   // zpátky na pás
    });
    this.input.on("gameobjectup", (_p: Phaser.Input.Pointer, objekt: Phaser.GameObjects.GameObject) => {
      if (objekt.getData("tahnuto")) return;
      if (objekt.getData("jeTecka")) { this.tuknutiNaTecku(); return; }
      const polozka = objekt.getData("polozka") as PolozkaNaPasu | undefined;
      if (polozka) this.vhod(polozka);   // ťuknutí = rovnou do hrnce
    });
  }

  private tuknutiNaTecku() {
    if (this.skonceno || !this.bezi) return;
    if (this.kypi) this.priklopit();
    else this.rekni(this.t.ted, "premysli");
  }

  // ——— Hra ———

  /** Surovina letí do hrnce; pravidla řeknou, jestli to bylo dobře */
  private vhod(polozka: PolozkaNaPasu) {
    if (this.skonceno || !this.bezi || polozka.pryc) return;
    this.sundejZPasu(polozka);

    const bodyPred = this.kolo.body;
    const vysledek = this.kolo.vhod(polozka.surovina, polozka.zkazena);
    const { hladina } = this.hrnec;
    this.tweens.add({
      targets: polozka.objekt, x: hladina.x, y: hladina.y, scale: 0.4, duration: chceOmezitPohyb() ? 1 : 240, ease: "Quad.in",
      onComplete: () => {
        polozka.objekt.destroy();
        this.hrnec.zhoupni(BARVY.horcice);
        // citoslovce vyskočí vlevo nebo vpravo u hrnce, ať nezakryje bublinu Tečky
        const strana = Phaser.Math.RND.sign();
        ukazCitoslovce(this, hladina.x + strana * Phaser.Math.Between(130, 170), hladina.y + 10,
          Phaser.Utils.Array.GetRandom(this.t.citoslovce));
      },
    });

    this.zareaguj(vysledek, this.kolo.body - bodyPred);
    this.obnovListu();
    this.obnovRecept();
    if (this.kolo.hotovo) this.skonci();
  }

  private zareaguj(vysledek: Vysledek, body: number) {
    if (vysledek !== "spravne") {
      this.ukazChybu(this.t[vysledek]);   // pravidla (kolo.vhod) chybu už započítala
      return;
    }
    this.rekni(Phaser.Utils.Array.GetRandom(this.t.spravne), "radost");
    ukazBody(this, HRNEC.x, this.hrnec.hladina.y - 40, body);
    if (this.kolo.kombo >= HODNOTY.komboOd) {
      ukazVelkyNapis(this, HRNEC.y + 30, doplnText(this.t.kombo, { kombo: this.kolo.kombo }));
    }
  }

  /** Ukáže chybu, kterou už započítala pravidla: srdíčko pukne, záblesk, třesení, Tečka „jejda“ */
  private ukazChybu(hlaska: string) {
    this.srdicka.nastav(this.kolo.zivoty);
    this.obnovListu();
    this.rekni(hlaska, "jejda");
    ukazBody(this, HRNEC.x, this.hrnec.hladina.y - 40, HODNOTY.bodyChyba);
    if (!chceOmezitPohyb()) {
      this.cameras.main.shake(260, 0.012);
      this.cameras.main.flash(180, BARVA_CHYBY.r, BARVA_CHYBY.g, BARVA_CHYBY.b);
    }
    if (this.kolo.prohra) this.skonci();
  }

  private sundejZPasu(polozka: PolozkaNaPasu) {
    polozka.pryc = true;
    polozka.objekt.disableInteractive();
    this.pas = this.pas.filter((naPasu) => naPasu.polozka !== polozka);
  }

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;
    if (this.kypi) { this.hrnec.prestanKypet(); this.schovejVarovani?.(); }
    this.pas.forEach(({ polozka }) => polozka.objekt.disableInteractive());
    this.tecka.disableInteractive();

    if (this.kolo.hotovo) this.kolo.pripoctiBonus(this.zbyvaSekund);
    const hvezdy = this.kolo.hvezdy(this.zbyvaSekund);
    this.obnovListu();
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

  /** „Co se pokazilo: 2× zkažená · 1× překypělo“ (prázdné, když nic) */
  private coSePokazilo(): string {
    const druhy = Object.entries(this.kolo.chybyPodleDruhu) as [DruhChyby, number][];
    const seznam = druhy.filter(([, pocet]) => pocet > 0)
      .map(([druh, pocet]) => doplnText(this.t.druhyChyb[druh], { n: pocet }))
      .join(" · ");
    return seznam ? doplnText(this.t.konecCoSePokazilo, { seznam }) : "";
  }

  /** Rada podle nejčastější chyby; když nebyla chyba a nedovařilo se, došel čas */
  private tipNaPriste(): string {
    const chyba = this.kolo.nejcastejsiChyba();
    if (chyba) return this.t.tipy[chyba];
    return this.kolo.hotovo ? "" : this.t.tipy.cas;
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
}
