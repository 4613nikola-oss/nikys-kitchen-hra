// Minihra Hrnec: ze skříněk kuchyňské linky vykukují suroviny a ty ťukáš na ty z receptu,
// než se schovají. Hlídáš srdíčka (chyby), zkažené suroviny a hrnec, který občas
// překypí – pak musíš ťuknout na Tečku, ať ho přiklopí.
// Pravidla a čísla obtížnosti jsou v src/hrnec/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { vytvorHrnec, type Hrnec as KresbaHrnce } from "../hrnec/kresbaHrnce";
import {
  HODNOTY, KoloHrnce, ZELENINOVA_POLEVKA, dalsiDoSupliku, dalsiPrekypeniZa, dobaVSupliku, intervalSupliku,
  type DruhChyby, type Vysledek,
} from "../hrnec/pravidla";
import { vytvorSuplik, type Suplik } from "../hrnec/suplik";
import { NAVRH, PRESAH, STRED, vycentrujKameru } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin, type Surovina } from "../suroviny";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { ukazBody, ukazCitoslovce, ukazVarovani, ukazVelkyNapis } from "../ui/efekty";
import { ukazKonecKola } from "../ui/konecKola";
import { navodUzVidel, ukazNavod, type Navod } from "../ui/navod";
import { vytvorObrazekSuroviny } from "../ui/obrazekSuroviny";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorObrazekSrdce, vytvorSrdicka, type Srdicka } from "../ui/srdicka";
import { vytvorTlacitko } from "../ui/tlacitko";
import { hrajeSePrstem } from "../zarizeni";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const OKRAJ = 40;
const LISTA_Y = 44;
const BODY_Y = 98;
const RECEPT = { y: 172, sirka: 640, vyska: 100, rozestup: 150 };
const HRNEC = { x: 320, y: 455 };
const TECKA = { x: 600, y: 330, velikost: 150 };
const POKLICKA = { x: HRNEC.x, y: 315 };   // kam Tečka skočí, když přiklápí hrnec
const BUBLINA = { x: 290, y: 262, sirka: 400 };
const OCASEK_BUBLINY = { x: TECKA.x - 60, y: TECKA.y - 10 };   // míří Tečce na tvář
const VAROVANI_Y = 435;
const LINKA = {
  deskaY: 598,                     // pracovní deska nad skříňkami
  sloupce: [140, 360, 580],
  radky: [698, 858],
  skrinka: { sirka: 196, vyska: 142 },
};
const ZRYCHLENI_V_SEKUNDACH = [30, 55];   // kdy se ukáže nápis „rychleji!“
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi", "premysli"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };   // terakota pro červený záblesk
const KLIC_NAVODU = "hra-hrnec-navod-videno";

type TextyHrnce = Texty["hrnec"];

export class Hrnec extends Phaser.Scene {
  private t!: TextyHrnce;
  private kolo!: KoloHrnce;
  private hrnec!: KresbaHrnce;
  private srdicka!: Srdicka;
  private skrinky: Suplik[] = [];
  private skonceno = false;
  /** Na mobilu a tabletu je hra svižnější (prstem se ťuká rychleji než myší) */
  private prstem = false;
  /** Hra běží (ne když je otevřený návod) */
  private bezi = false;

  // čas
  private uplynuloMs = 0;
  private zbyvaSekund = 0;
  private doDalsiSkrinky = 0;
  private zrychleniUkazano = new Set<number>();
  private zkazenaUkazana = false;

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
    this.prstem = hrajeSePrstem();
    this.bezi = false;
    this.uplynuloMs = 0;
    this.zbyvaSekund = HODNOTY.delkaKola;
    this.doDalsiSkrinky = 0;
    this.zrychleniUkazano.clear();
    this.zkazenaUkazana = false;
    this.doPrekypeni = HODNOTY.prvniPrekypeni * 1000;
    this.kypi = false;
    this.textyReceptu.clear();

    vycentrujKameru(this, "nahore");
    this.vytvorListu();
    this.vytvorRecept();
    this.hrnec = vytvorHrnec(this, HRNEC.x, HRNEC.y);
    this.vytvorTecku();
    this.vytvorLinku();
    this.rekni(this.t.start, "ahoj");

    // návod se sám ukáže jen napoprvé; jinak se hraje hned
    if (navodUzVidel(KLIC_NAVODU)) this.bezi = true;
    else this.otevriNavod();
  }

  /** Phaser volá každý snímek (asi 60× za sekundu); `delta` = ms od minulého snímku */
  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    this.uplynuloMs += delta;
    const uplynulo = this.uplynuloMs / 1000;

    this.otvirejSkrinky(delta, uplynulo);
    this.hlidejPrekypeni(delta);
    this.hlidejCas(uplynulo);
  }

  /** Návod přes hru; čas, skříňky i hrnec mezitím stojí */
  private otevriNavod() {
    if (this.skonceno) return;
    this.bezi = false;
    ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  /** Kroky návodu z textů, ke každému obrázek */
  private navod(): Navod {
    const { nadpis, kroky, zacit } = this.t.navod;
    const obrazky = [
      () => this.add.image(0, 0, klicSuroviny("rajce")),
      () => vytvorObrazekSuroviny(this, 0, 0, "mrkev", true),
      () => this.add.image(0, 0, klicTecky("jejda", TECKA.velikost)).setScale(0.7),
      () => vytvorObrazekSrdce(this),
    ];
    return { klicUlozeni: KLIC_NAVODU, nadpis, zacit, kroky: kroky.map((text, i) => ({ text, obrazek: obrazky[i] })) };
  }

  // ——— Stavba obrazovky ———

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

  /** Karta s receptem: co a kolikrát má do hrnce přijít */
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

  /** Tečka sedí u hrnce; ťuknutím ho přiklopí, když kypí */
  private vytvorTecku() {
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(9);
    this.tecka.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.tuknutiNaTecku());
  }

  /** Kuchyňská linka: pracovní deska a pod ní 2 × 3 skříňky.
   *  Linka sahá přes okraje návrhu, takže na širokém i vysokém okně vede až k jeho okrajům. */
  private vytvorLinku() {
    const { deskaY, sloupce, radky, skrinka } = LINKA;
    const sirka = NAVRH.sirka + 2 * PRESAH;
    const vyskaLinky = NAVRH.vyska - deskaY + PRESAH;
    this.add.rectangle(STRED.x, deskaY + vyskaLinky / 2, sirka, vyskaLinky, BARVY.drevo).setStrokeStyle(4, BARVY.inkoust);
    this.add.rectangle(STRED.x, deskaY + 4, sirka, 26, BARVY.inkoust);
    this.add.rectangle(STRED.x, deskaY, sirka, 26, BARVY.zelena).setStrokeStyle(4, BARVY.inkoust);

    this.skrinky = radky.flatMap((y) => sloupce.map((x) => vytvorSuplik(this, x, y, skrinka.sirka, skrinka.vyska)));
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

  /** Co chvíli otevře náhodnou volnou skříňku; ke konci častěji a na kratší dobu */
  private otvirejSkrinky(delta: number, uplynulo: number) {
    this.doDalsiSkrinky -= delta;
    if (this.doDalsiSkrinky > 0) return;
    this.doDalsiSkrinky = intervalSupliku(uplynulo, this.prstem);

    const volne = this.skrinky.filter((s) => !s.obsazeny());
    if (volne.length === 0) return;
    const skrinka = Phaser.Utils.Array.GetRandom(volne);
    const { surovina, zkazena } = dalsiDoSupliku(this.kolo, uplynulo);
    skrinka.otevri(surovina, zkazena, dobaVSupliku(uplynulo, this.prstem), (obrazek) => this.vhod(obrazek, surovina, zkazena));

    if (zkazena && !this.zkazenaUkazana) {
      this.zkazenaUkazana = true;
      this.rekni(this.t.varovaniZkazene, "jejda");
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
        ukazVelkyNapis(this, LINKA.deskaY, this.t.zrychluje, BARVY_TEXTU.terakota);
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
    this.schovejVarovani = ukazVarovani(this, HRNEC.x, VAROVANI_Y, this.t.prekypi, HODNOTY.casNaPoklicku);
  }

  private prestanKypet() {
    this.kypi = false;
    this.hrnec.prestanKypet();
    this.schovejVarovani?.();
    this.doPrekypeni = dalsiPrekypeniZa() * 1000;
  }

  private tuknutiNaTecku() {
    if (this.skonceno || !this.bezi) return;
    if (this.kypi) this.priklopit();
    else this.rekni(this.t.ted, "premysli");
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

  // ——— Hra ———

  /** Hráč ťukl na surovinu ve skříňce: letí do hrnce a pravidla řeknou, jestli to bylo dobře */
  private vhod(obrazek: Phaser.GameObjects.Container, surovina: Surovina, zkazena: boolean) {
    if (this.skonceno) { obrazek.destroy(); return; }

    const bodyPred = this.kolo.body;
    const vysledek = this.kolo.vhod(surovina, zkazena);
    const { hladina } = this.hrnec;
    this.tweens.add({
      targets: obrazek, x: hladina.x, y: hladina.y, scale: 0.4, duration: chceOmezitPohyb() ? 1 : 280, ease: "Quad.in",
      onComplete: () => {
        obrazek.destroy();
        this.hrnec.zhoupni(BARVY.horcice);
        // citoslovce vyskočí vlevo nebo vpravo u hrnce, ať nezakryje bublinu Tečky
        const strana = Phaser.Math.RND.sign();
        ukazCitoslovce(this, hladina.x + strana * Phaser.Math.Between(120, 160), hladina.y + 20,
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
      ukazVelkyNapis(this, HRNEC.y + 40, doplnText(this.t.kombo, { kombo: this.kolo.kombo }));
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

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;
    if (this.kypi) { this.hrnec.prestanKypet(); this.schovejVarovani?.(); }
    this.skrinky.forEach((skrinka) => skrinka.zavri());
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
    this.bublina = vytvorBublinu(this, BUBLINA.x, BUBLINA.y, text, OCASEK_BUBLINY, BUBLINA.sirka).setDepth(3);
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: this.bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
    }
  }
}
