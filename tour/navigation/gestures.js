// The accumulated displacement is in feet and degrees. Consume it by time
// instead of pointer-event count so a slow frame does not skip a wall.
export class TouchTravel {
  constructor() { this.clear(); }
  clear() { this.side = this.ahead = this.pitch = 0; }

  change([a,b], [c,d], width, height) {
    const span = (p,q) => Math.max(24, Math.hypot(p.x-q.x,p.y-q.y));
    const clamp = (n,limit) => Math.max(-limit, Math.min(n,limit));
    const scale = 5 / Math.min(width,height);
    this.ahead = clamp(this.ahead + 6 * Math.log(span(c,d) / span(a,b)), 9);
    this.side = clamp(this.side - (c.x + d.x - a.x - b.x) * scale, 7);
    this.pitch = clamp(this.pitch - (c.y + d.y - a.y - b.y) * 48 / height, 60);
  }

  step(seconds, controls) {
    if (!this.side && !this.ahead && !this.pitch) return;
    const amount = 1 - Math.exp(-16 * seconds);
    const k = Math.min(amount, 16 * seconds / (Math.hypot(this.side,this.ahead) || 1));
    const angle = controls.yaw * Math.PI / 180, sin = Math.sin(angle), cos = Math.cos(angle);
    const distance = k * controls.ability;
    controls.walker.move((this.side*cos + this.ahead*sin) * distance, (this.ahead*cos - this.side*sin) * distance);
    controls.turnBy(0, this.pitch * amount, 'mobile');
    this.side *= 1-k;
    this.ahead *= 1-k;
    this.pitch *= 1-amount;
    if (Math.hypot(this.side,this.ahead,this.pitch) < .002) this.clear();
  }
}
