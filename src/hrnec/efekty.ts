// Komiksové efekty Hrnce: citoslovce („ŠPLÍCH!“), velké nápisy (KOMBO, PÁS ZRYCHLUJE),
// vyskakující body a varování s vykřičníkem.
// Citoslovce zároveň nahrazují zvuky pro ty, kdo hrají potichu nebo neslyší.
import * as Phaser from "phaser";
import { NAVRH } from "../obrazovka";
import { BARVY, BARVY_TEXTU, PISMA } from "../styl";
import { chceOmezitPohyb } from "../ui/pristupnost";

/** Komiksové citoslovce v cípaté „výbuchové“ bublině */
export function ukazCitoslovce(scena: Phaser.Scene, x: number, y: number, text: string, barva: number = BARVY.horcice) {
  const vybuch = scena.add.star(0, 0, 12, 52, 78, barva).setStrokeStyle(5, BARVY.inkoust);
  const napis = scena.add.text(0, 0, text, {
    fontFamily: PISMA.komiks, fontSize: "40px", color: BARVY_TEXTU.inkoust,
  }).setOrigin(0.5);
  const prvek = scena.add.container(x, y, [vybuch, napis]).setDepth(6).setAngle(Phaser.Math.Between(-12, 12));

  if (chceOmezitPohyb()) {
    scena.time.delayedCall(700, () => prvek.destroy());
    return;
  }
  scena.tweens.add({ targets: prvek, scale: { from: 0.3, to: 1 }, duration: 160, ease: "Back.out" });
  scena.tweens.add({ targets: prvek, alpha: 0, y: y - 30, delay: 450, duration: 250, onComplete: () => prvek.destroy() });
}

/** Velký nápis přes obrazovku (KOMBO ×3!, PÁS ZRYCHLUJE!) */
export function ukazVelkyNapis(scena: Phaser.Scene, y: number, text: string, barvaTextu: string = BARVY_TEXTU.zelena) {
  const napis = scena.add.text(NAVRH.sirka / 2, y, text, {
    fontFamily: PISMA.komiks, fontSize: "64px", color: barvaTextu, stroke: BARVY_TEXTU.bila, strokeThickness: 10,
  }).setOrigin(0.5).setDepth(7).setAngle(-4);

  if (chceOmezitPohyb()) {
    scena.time.delayedCall(1000, () => napis.destroy());
    return;
  }
  scena.tweens.add({ targets: napis, scale: { from: 2, to: 1 }, duration: 220, ease: "Back.out" });
  scena.tweens.add({ targets: napis, alpha: 0, delay: 800, duration: 300, onComplete: () => napis.destroy() });
}

/** „+15“ nebo „−5“ vyletí nahoru a zmizí */
export function ukazBody(scena: Phaser.Scene, x: number, y: number, body: number) {
  const kladne = body > 0;
  const text = scena.add.text(x, y, kladne ? `+${body}` : `−${Math.abs(body)}`, {
    fontFamily: PISMA.komiks, fontSize: "56px", color: kladne ? BARVY_TEXTU.zelena : BARVY_TEXTU.terakota,
    stroke: BARVY_TEXTU.bila, strokeThickness: 8,
  }).setOrigin(0.5).setDepth(6);
  scena.tweens.add({ targets: text, y: y - 90, alpha: 0, duration: chceOmezitPohyb() ? 1000 : 800, onComplete: () => text.destroy() });
}

/**
 * Varování s velkým vykřičníkem a ubývajícím proužkem času.
 * Vrátí funkci, která varování schová.
 */
export function ukazVarovani(scena: Phaser.Scene, x: number, y: number, text: string, dobaMs: number): () => void {
  const vybuch = scena.add.star(0, 0, 14, 70, 100, BARVY.horcice).setStrokeStyle(6, BARVY.inkoust);
  const vykricnik = scena.add.text(0, -6, "!", {
    fontFamily: PISMA.komiks, fontSize: "120px", color: BARVY_TEXTU.terakota, stroke: BARVY_TEXTU.inkoust, strokeThickness: 6,
  }).setOrigin(0.5);
  const popis = scena.add.text(0, 118, text.toUpperCase(), {
    fontFamily: PISMA.komiks, fontSize: "36px", color: BARVY_TEXTU.bila, backgroundColor: BARVY_TEXTU.tmavePozadi,
    padding: { x: 14, y: 4 },
  }).setOrigin(0.5);
  const SIRKA_PROUZKU = 220;
  const ram = scena.add.rectangle(0, 160, SIRKA_PROUZKU, 18, BARVY.bila).setStrokeStyle(4, BARVY.inkoust);
  const prouzek = scena.add.rectangle(-SIRKA_PROUZKU / 2, 160, SIRKA_PROUZKU, 18, BARVY.terakota).setOrigin(0, 0.5);
  const prvek = scena.add.container(x, y, [vybuch, vykricnik, popis, ram, prouzek]).setDepth(8);

  scena.tweens.add({ targets: prouzek, scaleX: 0, duration: dobaMs });   // čas ubývá (i bez animací – je to informace)
  if (!chceOmezitPohyb()) {
    scena.tweens.add({ targets: prvek, scale: { from: 0, to: 1 }, duration: 200, ease: "Back.out" });
    scena.tweens.add({ targets: vybuch, angle: 360, duration: 4000, repeat: -1 });
    scena.tweens.add({ targets: vykricnik, scale: 1.15, duration: 200, yoyo: true, repeat: -1 });
  }
  return () => prvek.destroy();
}
