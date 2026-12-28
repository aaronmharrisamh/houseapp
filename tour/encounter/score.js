// All sustained parts are multiples of the same 860 ms beat. Keep the
// quiet layers running while the strings recede, so the phrase continues.
import { clip, soundOn } from '../shared/sound.js';

// Leave the horn, scream and heartbeat to the encounter. Both loops share
// the same playback rate so their musical phrases stay together.
export class SearchMusic {
  constructor(play = clip) {
    this.play = play;
    this.stop();
  }
  stop() {
    for (const voice of [this.choir, this.strings, this.noise]) voice?.stop();
    this.choir = this.strings = this.noise = null;
    this.level = -1;
    this.wait = 7;
  }
  sound(name, volume) {
    if (!soundOn()) return;
    this.noise?.stop();
    this.noise = this.play(name, { volume, rate: .78 });
    this.wait = 9 + Math.random() * 14;
  }
  step(dt, dusk) {
    if (dusk <= .12 || !soundOn()) {
      if (this.level >= 0 || this.noise) this.stop();
      return;
    }
    if (this.level < 0) {
      const options = { volume:0, loop:true, rate:.8 };
      this.choir = this.play('horror/choir-1', options);
      this.strings = this.play('horror/strings-1', options);
    }
    const mix = Math.min(1, (dusk - .12) / .52);
    if (Math.abs(mix - this.level) > .01) {
      this.choir?.level(.067 * mix, 1.1);
      this.strings?.level(.045 * mix * mix, 1.6);
      this.level = mix;
    }
    this.wait -= dt;
    if (this.wait <= 0) {
      const noise = Math.random() < .5 ? 'horror/drops-1' : 'door/handle-2';
      this.sound(noise, .034 + .052 * mix);
    }
  }
}

// Match the different attack and sustain levels of the four recordings.
export const themeGains = { stranger:.30, witch:.20, twins:.255, alien:.245 };

export class Score {
  constructor(play = clip) { this.play = play; }
  layers = new Map();
  next = 0;
  intensity = 0;

  voice(name, volume, loop = false, delay = 0) {
    const voice = this.play(`horror/${name}-1`, { volume, loop, delay });
    if (voice) this.layers.set(name, voice);
  }
  start(theme = null) {
    this.stop();
    this.theme = Object.hasOwn(themeGains, theme) ? theme : null;
    this.voice('horn', 0.23);
    this.voice('scream', 0.22, false, 0.06);
    this.bed();
  }
  bed() {
    this.voice('heart', 0.22, true);
    this.voice('drops', 0.043, true);
    if (this.theme) {
      const name = this.theme;
      this.voice(name, themeGains[name]*.65, true);
      const voice = this.layers.get(name);
      // A missing track in a partial offline copy must not mute the chase.
      voice?.ready.then(ok => {
        if (ok || this.layers.get(name) !== voice) return;
        this.layers.delete(name);
        this.theme = null;
        this.original();
      });
    } else this.original();
  }
  original() {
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
    if (this.theme) this.layers.get(this.theme)?.level(themeGains[this.theme]*(.58+.42*mix),.16);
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
