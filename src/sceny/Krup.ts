// Minihra Křup!: Tečka skládá talíř. Na prkénku se objeví kousek jídla a hráč ťukne na část
// talíře, kam patří (polovina zelenina a ovoce, čtvrtina bílkoviny, čtvrtina příloha), nebo ho odloží.
// Na počítači jde hrát i klávesami 1, 2, 3 (části talíře) a 4 (odložit).
// Pravidla jsou v src/krup/pravidla.ts, tady je jen to, co je vidět.
import * as Phaser from "phaser";
import { CASTI, HODNOTY, KoloKrup, castJidla, type Cast, type Cil, type DruhChyby, type Kousek, type Vysledek } from "../krup/pravidla";
import { STRED, vycentrujKameru } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { klicSuroviny, nactiObrazkySurovin, type Surovina } from "../suroviny";
import { klicTecky, nactiTecku, type Nalada } from "../tecka";
import { doplnText, nactiJazyk, texty, type Texty } from "../texty/jazyk";
import { vytvorBublinu } from "../ui/bublina";
import { ukazBody, ukazCitoslovce, ukazVelkyNapis } from "../ui/efekty";
import { ukazKonecKola } from "../ui/konecKola";
import { vytvorListu, type Lista } from "../ui/lista";
import { navodUzVidel, ukazNavod, type Navod } from "../ui/navod";
import { vytvorObrazekSuroviny } from "../ui/obrazekSuroviny";
import { ukazPredelChodu } from "../ui/predelChodu";
import { chceOmezitPohyb } from "../ui/pristupnost";
import { vytvorTlacitko } from "../ui/tlacitko";
import { hrajeSePrstem } from "../zarizeni";

// Rozvržení obrazovky (návrh 720 × 960, viz obrazovka.ts)
const NADPIS_TALIRE_Y = 146;
const TALIR = { x: STRED.x, y: 405, polomer: 205, okraj: 20 };
const BARVY_CASTI: Record<Cast, number> = { zelenina: BARVY.mata, bilkovina: BARVY.ruzova, priloha: BARVY.vanilka };
/** Kde na talíři leží popisek části (od středu talíře) */
const POPISKY: Record<Cast, { x: number; y: number }> = {
  zelenina: { x: -105, y: -145 }, bilkovina: { x: 108, y: -24 }, priloha: { x: 108, y: 24 },
};
/** Místa pro kousky podle toho, kolik jich do části patří (od středu talíře) */
const MISTA: Record<Cast, Record<number, readonly { x: number; y: number }[]>> = {
  zelenina: {
    2: [{ x: -105, y: -45 }, { x: -105, y: 70 }],
    4: [{ x: -150, y: -40 }, { x: -65, y: -40 }, { x: -150, y: 70 }, { x: -65, y: 70 }],
  },
  bilkovina: { 1: [{ x: 95, y: -100 }], 2: [{ x: 60, y: -115 }, { x: 140, y: -70 }] },
  priloha: { 1: [{ x: 95, y: 100 }], 2: [{ x: 60, y: 115 }, { x: 140, y: 70 }] },
};
const MISTO = { polomer: 33, meritko: 0.62 };
/** Razítko PLNO! na části, do které už nic nepatří (od středu talíře) */
const RAZITKA: Record<Cast, { x: number; y: number }> = {
  zelenina: { x: -105, y: 15 }, bilkovina: { x: 100, y: -95 }, priloha: { x: 100, y: 95 },
};
const NAPOVEDA_ODLOZIT_DO_CHODU = 1;   // v prvním chodu tlačítko Odložit samo zabliká, když je potřeba
const PRKENKO = { x: STRED.x, y: 735, sirka: 220, vyska: 120, meritko: 1.15 };
const ODPOCET = { y: 812, sirka: 200, vyska: 12 };
const ODLOZIT = { x: 605, y: 735, sirka: 180, vyska: 64 };
const TECKA = { x: 95, y: 790, velikost: 130 };
const BUBLINA = { x: 410, y: 895, sirka: 460 };
const VELIKOST_OBRAZKU = 96;
const PRESTAVKA_PO_TALIRI = 900;
const PRESTAVKA_PRED_PREDELEM = 900;
const DOBA_BUBLINY = 2600;
const NALADY: readonly Nalada[] = ["ahoj", "radost", "jejda", "slavi"];
const BARVA_CHYBY = { r: 162, g: 78, b: 51 };
const KLIC_NAVODU = "hra-krup-navod-videno";
const KLAVESY: Record<string, Cil> = { ONE: "zelenina", TWO: "bilkovina", THREE: "priloha", FOUR: "odlozit" };

type TextyKrup = Texty["krup"];

export class Krup extends Phaser.Scene {
  private t!: TextyKrup;
  private kolo!: KoloKrup;
  private lista!: Lista;
  private skonceno = false;
  private bezi = false;
  private uplynuloMs = 0;
  private zbyvaSekund = 0;

  private nadpisTalire!: Phaser.GameObjects.Text;
  private talir!: Phaser.GameObjects.Container;
  private mista!: Phaser.GameObjects.Container;
  private naTaliri!: Phaser.GameObjects.Container;
  private naPrkenku?: Phaser.GameObjects.Container;
  private odpocet!: Phaser.GameObjects.Rectangle;
  private razitka!: Record<Cast, Phaser.GameObjects.Text>;
  private zvyrazneniOdlozit!: Phaser.GameObjects.Rectangle;
  private blikaniOdlozit?: Phaser.Tweens.Tween;
  private napovedaOdlozitUkazana = false;

  private tecka!: Phaser.GameObjects.Image;
  private bublina?: Phaser.GameObjects.Container;
  private schovaniBubliny?: Phaser.Time.TimerEvent;
  private navratNalady?: Phaser.Time.TimerEvent;

  constructor() {
    super("Krup");
  }

  preload() {
    nactiTecku(this, NALADY, TECKA.velikost);
    nactiObrazkySurovin(this, VELIKOST_OBRAZKU);
  }

  create() {
    this.t = texty(nactiJazyk()).krup;
    this.kolo = new KoloKrup();
    this.skonceno = false;
    this.bezi = false;
    this.naPrkenku = undefined;
    this.napovedaOdlozitUkazana = false;
    this.zacniCasChodu();

    vycentrujKameru(this, "nahore");
    this.lista = vytvorListu(this, this.t, HODNOTY.zivoty, {
      zpet: () => this.scene.start("Uvod"),
      navod: () => { if (this.bezi) this.otevriNavod(); },
    });
    this.nadpisTalire = this.add.text(STRED.x, NADPIS_TALIRE_Y, "", {
      fontFamily: PISMA.komiks, fontSize: "38px", color: BARVY_TEXTU.zelena,
    }).setOrigin(0.5);
    this.vytvorTalir();
    this.vytvorPrkenko();
    // zelená záře za tlačítkem Odložit – nápověda, že tohle jídlo se už nevejde
    this.zvyrazneniOdlozit = this.add.rectangle(ODLOZIT.x + 3, ODLOZIT.y + 3, ODLOZIT.sirka + 26, ODLOZIT.vyska + 26, BARVY.zelena)
      .setRounded(26).setVisible(false);
    vytvorTlacitko(this, ODLOZIT.x, ODLOZIT.y, this.popisOdlozit(), () => this.poloz("odlozit"), {
      sirka: ODLOZIT.sirka, vyska: ODLOZIT.vyska, barva: BARVY.bila, barvaHover: BARVY.mata, barvaTextu: BARVY_TEXTU.inkoust,
    });
    this.tecka = this.add.image(TECKA.x, TECKA.y, klicTecky("ahoj", TECKA.velikost)).setDepth(3);
    this.ovladani();
    this.obnovNadpisTalire();
    this.obnovListu();
    this.rekni(hrajeSePrstem() ? this.t.start : this.t.startKlavesy, "ahoj");

    if (navodUzVidel(KLIC_NAVODU)) this.bezi = true;
    else ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  update(_cas: number, delta: number) {
    if (this.skonceno || !this.bezi) return;
    this.uplynuloMs += delta;
    const uplynulo = this.uplynuloMs / 1000;
    const zmena = this.kolo.obnov(delta, uplynulo);
    if (zmena.propadl) this.propadlo(zmena.propadl.potrebny);
    if (zmena.novy) this.ukazKousek(zmena.novy);
    const kousek = this.kolo.kousek;
    this.odpocet.setScale(kousek ? Phaser.Math.Clamp(kousek.zbyvaMs / kousek.vydrzMs, 0, 1) : 0, 1);
    this.hlidejCas(uplynulo);
  }

  private otevriNavod() {
    if (this.skonceno) return;
    this.bezi = false;
    ukazNavod(this, this.navod(), () => { this.bezi = true; });
  }

  private navod(): Navod {
    const { nadpis, zacit } = this.t.navod;
    const kroky = hrajeSePrstem() ? this.t.navod.kroky : this.t.navod.krokyKlavesy;
    const obrazky: Surovina[] = ["brokolice", "kure", "chleba", "ryze"];
    return {
      klicUlozeni: KLIC_NAVODU, nadpis, zacit,
      kroky: kroky.map((text, i) => ({ text, obrazek: () => this.add.image(0, 0, klicSuroviny(obrazky[i])) })),
    };
  }

  private popisOdlozit(): string {
    return hrajeSePrstem() ? this.t.odlozit : `${this.t.odlozit} (4)`;
  }

  // ——— Stavba obrazovky ———

  /** Kulatý talíř rozdělený na půlku a dvě čtvrtky, s popisky a prázdnými místy */
  private vytvorTalir() {
    const { polomer, okraj } = TALIR;
    const kresba = this.add.graphics();
    kresba.fillStyle(BARVY.inkoust).fillCircle(8, 8, polomer + okraj);               // stín
    kresba.fillStyle(BARVY.bila).fillCircle(0, 0, polomer + okraj);
    kresba.lineStyle(5, BARVY.inkoust).strokeCircle(0, 0, polomer + okraj);
    // části: Phaser měří úhly od východu po směru hodinových ručiček
    const uhly: Record<Cast, [number, number]> = { zelenina: [90, 270], bilkovina: [270, 360], priloha: [0, 90] };
    for (const cast of CASTI) {
      const [od, po] = uhly[cast];
      kresba.fillStyle(BARVY_CASTI[cast]).slice(0, 0, polomer, Phaser.Math.DegToRad(od), Phaser.Math.DegToRad(po)).fillPath();
    }
    kresba.lineStyle(5, BARVY.inkoust).strokeCircle(0, 0, polomer);
    kresba.lineBetween(0, -polomer, 0, polomer).lineBetween(0, 0, polomer, 0);

    const popisky = CASTI.map((cast, i) => {
      const cislo = hrajeSePrstem() ? "" : `${i + 1}  `;
      return this.add.text(POPISKY[cast].x, POPISKY[cast].y, cislo + this.t.casti[cast], {
        fontFamily: PISMA.komiks, fontSize: "24px", color: BARVY_TEXTU.inkoust, align: "center",
      }).setOrigin(0.5);
    });
    this.mista = this.add.container(0, 0);
    this.naTaliri = this.add.container(0, 0);
    const razitka = {} as Record<Cast, Phaser.GameObjects.Text>;
    for (const cast of CASTI) {
      razitka[cast] = this.add.text(RAZITKA[cast].x, RAZITKA[cast].y, this.t.plnoRazitko, {
        fontFamily: PISMA.komiks, fontSize: "40px", color: BARVY_TEXTU.bila, backgroundColor: BARVY_TEXTU.zelena,
        padding: { x: 12, y: 2 },
      }).setOrigin(0.5).setAngle(-10).setVisible(false);
    }
    this.razitka = razitka;
    this.talir = this.add.container(TALIR.x, TALIR.y, [kresba, ...popisky, this.mista, this.naTaliri, ...Object.values(razitka)]);
    this.nakresliMista();
  }

  /** Prázdná kolečka: kolik kousků do které části ještě patří */
  private nakresliMista() {
    this.mista.removeAll(true);
    for (const cast of CASTI) {
      for (const bod of this.mistaCasti(cast)) {
        this.mista.add(this.add.circle(bod.x, bod.y, MISTO.polomer, BARVY.bila, 0.55).setStrokeStyle(3, BARVY.inkoust, 0.35));
      }
    }
  }

  private mistaCasti(cast: Cast): readonly { x: number; y: number }[] {
    return MISTA[cast][this.kolo.chod.objednavka[cast]] ?? [];
  }

  /** Dřevěné prkénko, na kterém se objevují kousky, a proužek času pod ním */
  private vytvorPrkenko() {
    const { x, y, sirka, vyska } = PRKENKO;
    this.add.rectangle(x + 6, y + 6, sirka, vyska, BARVY.inkoust).setRounded(24);
    this.add.rectangle(x, y, sirka, vyska, BARVY.drevo).setRounded(24).setStrokeStyle(5, BARVY.inkoust);
    this.add.circle(x + sirka / 2 - 22, y, 9, BARVY.papir).setStrokeStyle(4, BARVY.inkoust);   // dírka na pověšení
    this.add.rectangle(x, ODPOCET.y, ODPOCET.sirka, ODPOCET.vyska, BARVY.bila).setStrokeStyle(3, BARVY.inkoust);
    this.odpocet = this.add.rectangle(x - ODPOCET.sirka / 2, ODPOCET.y, ODPOCET.sirka, ODPOCET.vyska, BARVY.horcice).setOrigin(0, 0.5);
  }

  private ukazKousek(kousek: Kousek) {
    this.naPrkenku?.destroy();
    const prvek = vytvorObrazekSuroviny(this, PRKENKO.x - 12, PRKENKO.y, kousek.jidlo, false, kousek.zlate)
      .setScale(PRKENKO.meritko).setDepth(4);
    this.naPrkenku = prvek;
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: prvek, scale: { from: 0.2, to: PRKENKO.meritko }, duration: 200, ease: "Back.out" });
    }
    if (this.kolo.zbyva(castJidla(kousek.jidlo)) === 0) this.napovezOdlozit();
  }

  /** Jídlo patří do plné části: v prvním chodu zabliká Odložit a Tečka to poprvé vysvětlí */
  private napovezOdlozit() {
    if (this.kolo.cisloChodu > NAPOVEDA_ODLOZIT_DO_CHODU) return;
    this.zvyrazneniOdlozit.setVisible(true).setAlpha(1);
    if (!chceOmezitPohyb()) {
      this.blikaniOdlozit = this.tweens.add({ targets: this.zvyrazneniOdlozit, alpha: 0.25, duration: 380, yoyo: true, repeat: -1 });
    }
    if (!this.napovedaOdlozitUkazana) {
      this.napovedaOdlozitUkazana = true;
      this.rekni(hrajeSePrstem() ? this.t.napovedaOdlozit : this.t.napovedaOdlozitKlavesy, "ahoj");
    }
  }

  private schovejNapovedu() {
    this.blikaniOdlozit?.remove();
    this.blikaniOdlozit = undefined;
    this.zvyrazneniOdlozit.setVisible(false);
  }

  /** PLNO! na částech, kam už nic nepatří */
  private obnovRazitka() {
    for (const cast of CASTI) this.razitka[cast].setVisible(this.kolo.zbyva(cast) === 0 && !this.kolo.talirHotovy);
  }

  private obnovNadpisTalire() {
    this.nadpisTalire.setText(doplnText(this.t.talir, { n: this.kolo.cisloTalire, z: this.kolo.chod.talire }));
  }

  private obnovListu() {
    this.lista.nastav(this.zbyvaSekund, this.kolo.body);
  }

  // ——— Ovládání a hra ———

  private ovladani() {
    // ťuknutí kamkoli na talíř: podle místa se pozná část
    this.input.on("pointerup", (ukazatel: Phaser.Input.Pointer) => {
      const dx = ukazatel.worldX - TALIR.x;
      const dy = ukazatel.worldY - TALIR.y;
      if (Math.hypot(dx, dy) > TALIR.polomer + TALIR.okraj) return;
      this.poloz(dx < 0 ? "zelenina" : dy < 0 ? "bilkovina" : "priloha");
    });
    const klavesnice = this.input.keyboard;
    if (!klavesnice) return;
    for (const [klavesa, cil] of Object.entries(KLAVESY)) {
      klavesnice.on(`keydown-${klavesa}`, () => this.poloz(cil));
      klavesnice.on(`keydown-NUMPAD_${klavesa}`, () => this.poloz(cil));
    }
  }

  private poloz(cil: Cil) {
    if (this.skonceno || !this.bezi) return;
    const kousek = this.kolo.kousek;
    const prvek = this.naPrkenku;
    const bodyPred = this.kolo.body;
    const vysledek = this.kolo.poloz(cil);
    if (vysledek === "nic" || !kousek || !prvek) return;
    this.naPrkenku = undefined;
    this.schovejNapovedu();
    this.zareaguj(vysledek, kousek, prvek, this.kolo.body - bodyPred);
    this.obnovListu();

    if (vysledek === "spatnaCast" || vysledek === "plno") {
      this.lista.nastavZivoty(this.kolo.zivoty);
      if (this.kolo.prohra) this.skonci();
    } else if (vysledek === "spravne" && this.kolo.talirHotovy) {
      this.talirHotovy();
    }
  }

  private zareaguj(vysledek: Exclude<Vysledek, "nic">, kousek: Kousek, prvek: Phaser.GameObjects.Container, body: number) {
    const cast = castJidla(kousek.jidlo);
    switch (vysledek) {
      case "spravne": {
        this.polozNaTalir(prvek, cast);
        this.obnovRazitka();
        const text = kousek.zlate ? this.t.zlate : Phaser.Utils.Array.GetRandom(this.t.citoslovce);
        ukazCitoslovce(this, PRKENKO.x, PRKENKO.y - 90, text);
        ukazBody(this, PRKENKO.x + 90, PRKENKO.y - 40, body);
        if (this.kolo.kombo >= HODNOTY.komboOd) {
          ukazVelkyNapis(this, TALIR.y, doplnText(this.t.kombo, { kombo: this.kolo.kombo }));
        }
        if (Math.random() < 0.3) this.rekni(Phaser.Utils.Array.GetRandom(this.t.spravne), "radost");
        else this.nalada("radost");
        return;
      }
      case "odlozeno":
      case "skoda":
        this.odlozPryc(prvek);
        if (vysledek === "odlozeno") { ukazBody(this, ODLOZIT.x, ODLOZIT.y - 50, body); this.rekni(this.t.odlozeno, "radost"); }
        else this.rekni(this.t.skoda, "jejda");
        return;
      case "spatnaCast":
      case "plno":
        this.zahodChybu(prvek);
        ukazBody(this, PRKENKO.x, PRKENKO.y - 60, HODNOTY.bodyChyba);
        if (!chceOmezitPohyb()) this.cameras.main.flash(160, BARVA_CHYBY.r, BARVA_CHYBY.g, BARVA_CHYBY.b);
        this.rekni(vysledek === "plno" ? this.t.plno
          : doplnText(this.t.spatnaCast, { jidlo: this.t.jidla[kousek.jidlo], cast: this.t.castiVeVete[cast] }), "jejda");
    }
  }

  /** Kousek přeletí z prkénka na své místo na talíři a zůstane tam */
  private polozNaTalir(prvek: Phaser.GameObjects.Container, cast: Cast) {
    const bod = this.mistaCasti(cast)[this.kolo.na(cast) - 1] ?? { x: 0, y: 0 };
    const cilX = TALIR.x + bod.x;
    const cilY = TALIR.y + bod.y;
    this.tweens.add({
      targets: prvek, x: cilX, y: cilY, scale: MISTO.meritko, duration: chceOmezitPohyb() ? 1 : 280, ease: "Quad.out",
      onComplete: () => {
        prvek.setPosition(bod.x, bod.y);
        this.naTaliri.add(prvek);
      },
    });
  }

  private odlozPryc(prvek: Phaser.GameObjects.Container) {
    this.tweens.add({
      targets: prvek, x: ODLOZIT.x, y: ODLOZIT.y, scale: 0.3, alpha: 0, duration: chceOmezitPohyb() ? 1 : 300, ease: "Quad.in",
      onComplete: () => prvek.destroy(),
    });
  }

  private zahodChybu(prvek: Phaser.GameObjects.Container) {
    if (chceOmezitPohyb()) { prvek.destroy(); return; }
    this.tweens.add({
      targets: prvek, angle: { from: -12, to: 12 }, duration: 70, yoyo: true, repeat: 2,
      onComplete: () => this.tweens.add({ targets: prvek, alpha: 0, scale: 1.5, duration: 200, onComplete: () => prvek.destroy() }),
    });
  }

  /** Nikdo kousek nepoložil – zmizí; vadí jen, když na talíři chyběl */
  private propadlo(potrebny: boolean) {
    const prvek = this.naPrkenku;
    this.naPrkenku = undefined;
    this.schovejNapovedu();
    if (prvek) this.tweens.add({ targets: prvek, alpha: 0, y: prvek.y + 40, duration: 220, onComplete: () => prvek.destroy() });
    if (potrebny) this.rekni(this.t.propadlo, "jejda");
  }

  /** Talíř je složený: KŘUP!, chvilka na radost, pak prázdný talíř (nebo konec chodu) */
  private talirHotovy() {
    ukazVelkyNapis(this, TALIR.y, this.t.talirHotovy);
    this.nalada("slavi");
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: this.talir, scale: { from: 1.08, to: 1 }, duration: 320, ease: "Back.out" });
    }
    this.time.delayedCall(PRESTAVKA_PO_TALIRI, () => {
      if (this.skonceno) return;
      if (this.kolo.hotovo) { this.dokonciChod(); return; }
      this.kolo.novyTalir();
      this.naTaliri.removeAll(true);
      this.obnovRazitka();
      this.obnovNadpisTalire();
    });
  }

  private hlidejCas(uplynulo: number) {
    const zbyva = Math.max(0, Math.ceil(this.kolo.chod.delka - uplynulo));
    if (zbyva !== this.zbyvaSekund) {
      this.zbyvaSekund = zbyva;
      this.obnovListu();
    }
    if (zbyva === 0) this.skonci();
  }

  // ——— Chody ———

  private zacniCasChodu() {
    this.uplynuloMs = 0;
    this.zbyvaSekund = this.kolo.chod.delka;
  }

  private dokonciChod() {
    if (this.skonceno) return;
    if (this.kolo.vsechnoHotovo) { this.skonci(); return; }

    this.bezi = false;
    this.kolo.pripoctiBonus(this.zbyvaSekund);
    this.obnovListu();
    this.navratNalady?.remove();
    this.tecka.setTexture(klicTecky("slavi", TECKA.velikost));
    ukazVelkyNapis(this, STRED.y, this.t.chody.hotovo);

    this.time.delayedCall(PRESTAVKA_PRED_PREDELEM, () => {
      const zivotyPred = this.kolo.zivoty;
      this.kolo.dalsiChod();
      const { nazev } = this.kolo.chod;
      ukazPredelChodu(this, {
        nadpis: doplnText(this.t.chody.nadpis, { n: this.kolo.cisloChodu }),
        nazev: this.t.chody.nazvy[nazev],
        popis: this.t.chody.popisy[nazev],
        pokracovat: this.t.chody.pokracovat,
      }, () => this.zacniDalsiChod(this.kolo.zivoty > zivotyPred));
    });
  }

  private zacniDalsiChod(srdickoZpatky: boolean) {
    this.naTaliri.removeAll(true);
    this.naPrkenku?.destroy();
    this.naPrkenku = undefined;
    this.nakresliMista();
    this.obnovRazitka();
    this.schovejNapovedu();
    this.obnovNadpisTalire();
    this.zacniCasChodu();
    this.lista.nastavZivoty(this.kolo.zivoty);
    this.obnovListu();
    this.rekni(srdickoZpatky ? this.t.chody.srdicko : this.t.chody.start[this.kolo.chod.nazev], "radost");
    this.bezi = true;
  }

  private skonci() {
    if (this.skonceno) return;
    this.skonceno = true;

    if (this.kolo.vsechnoHotovo) this.kolo.pripoctiBonus(this.zbyvaSekund);
    const hvezdy = this.kolo.hvezdy();
    this.obnovListu();
    this.navratNalady?.remove();
    this.tecka.setTexture(klicTecky(hvezdy > 0 ? "slavi" : "jejda", TECKA.velikost));

    let nadpis = this.t.konecCas;
    if (this.kolo.vsechnoHotovo) nadpis = this.t.konecHotovo;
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

  private coSePokazilo(): string {
    const druhy = Object.entries(this.kolo.chybyPodleDruhu) as [DruhChyby, number][];
    const seznam = druhy.filter(([, pocet]) => pocet > 0)
      .map(([druh, pocet]) => doplnText(this.t.druhyChyb[druh], { n: pocet }))
      .join(" · ");
    return seznam ? doplnText(this.t.konecCoSePokazilo, { seznam }) : "";
  }

  private tipNaPriste(): string {
    const chyba = this.kolo.nejcastejsiChyba();
    if (chyba) return this.t.tipy[chyba];
    return this.kolo.vsechnoHotovo ? "" : this.t.tipy.cas;
  }

  // ——— Tečka mluví ———

  private nalada(nalada: Nalada) {
    this.tecka.setTexture(klicTecky(nalada, TECKA.velikost));
    this.navratNalady?.remove();
    this.navratNalady = this.time.delayedCall(900, () => {
      if (!this.skonceno) this.tecka.setTexture(klicTecky("ahoj", TECKA.velikost));
    });
  }

  private rekni(text: string, nalada: Nalada) {
    this.nalada(nalada);
    this.bublina?.destroy();
    this.schovaniBubliny?.remove();
    const ocasek = { x: TECKA.x + 55, y: TECKA.y + 45 };
    const bublina = vytvorBublinu(this, BUBLINA.x, BUBLINA.y, text, ocasek, BUBLINA.sirka).setDepth(3);
    this.bublina = bublina;
    if (!chceOmezitPohyb()) {
      this.tweens.add({ targets: bublina, scale: { from: 0.85, to: 1 }, duration: 160, ease: "Back.out" });
    }
    this.schovaniBubliny = this.time.delayedCall(DOBA_BUBLINY, () => bublina.destroy());
  }
}
