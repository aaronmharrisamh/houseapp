// All sustained parts are multiples of the same 860 ms beat. Keep the
// quiet layers running while the strings recede, so the phrase continues.
import { clip, soundOn } from '../shared/sound.js';

export class Score {
  layers = new Map();
  next = 0;
  intensity = 0;

  voice(name, volume, loop = false, delay = 0) {
    const voice = clip(`horror/${name}-1`, { volume, loop, delay });
    if (voice) this.layers.set(name, voice);
  }
  start() {
    this.stop();
    this.voice('horn', 0.23);
    this.voice('scream', 0.22, false, 0.06);
    this.bed();
  }
  bed() {
    this.voice('heart', 0.22, true);
    this.voice('drops', 0.043, true);
    this.voice('choir', 0.1, true);
    this.voice('strings', 0.13, true);
  }
  update(encounter, dt) {
    if (!soundOn()) { this.stop(); return; }
    if (!this.layers.size) this.bed();
    this.next -= dt;
    if (this.next > 0) return;
    this.next = 0.1;
    const distance = encounter.away;
    const near = Math.min(1, Math.max(0, (13 - distance) / 10));
    const approaching = this.previous - distance > 0.05;
    this.previous = distance;
    this.intensity = Math.max(near, encounter.seen ? 0.88 : approaching && distance < 17 ? 0.35 : 0);
    const mix = this.intensity;
    for (const [name, volume] of Object.entries({
      strings: 0.22 * mix, choir: 0.065 + 0.065 * mix,
      drops: 0.089 - 0.052 * mix, heart: 0.16 + 0.13 * near,
    })) this.layers.get(name)?.level(volume, mix > 0.6 ? 0.12 : 0.4);
  }
  finish() { this.stop(); this.voice('harp', 0.24); }
  stop() {
    for (const voice of this.layers.values()) voice.stop();
    this.layers.clear();
    this.previous = this.next = this.intensity = 0;
  }
}
