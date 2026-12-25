// Draws only the rows on screen. Browsers limit how tall an element can be (Firefox: about 17 million pixels),
// so very long lists use a shorter scrollbar and map it to the real position.
const ROW = 22, MAX = 8_000_000, EXTRA = 12;

export class VList<T> {
  private box: HTMLElement; private spacer: HTMLElement; private win: HTMLElement;
  private total = 0; private pos = 0; private lastTop = 0; private seq = 0; private settle = 0;
  private fetch: (from: number, to: number) => Promise<T[]>; private draw: (row: T, index: number) => HTMLElement;
  constructor(box: HTMLElement, fetch: (from: number, to: number) => Promise<T[]>, draw: (row: T, index: number) => HTMLElement) {
    this.box = box; this.fetch = fetch; this.draw = draw;
    this.spacer = document.createElement('div'); this.spacer.className = 'vspace';
    this.win = document.createElement('div'); this.win.className = 'vwin';
    this.spacer.append(this.win); box.replaceChildren(this.spacer);
    box.addEventListener('scroll', () => this.onScroll(), { passive: true });
    new ResizeObserver(() => void this.render()).observe(box);
  }
  private get height() { return Math.min(MAX, this.total * ROW); }
  private get scaled() { return this.total * ROW > MAX; }
  private get maxPos() { return Math.max(0, this.total * ROW - this.box.clientHeight); }
  private get maxTop() { return Math.max(1, this.height - this.box.clientHeight); }
  get page() { return Math.max(1, Math.floor(this.box.clientHeight / ROW) - 1); }

  setTotal(n: number, keep = false): Promise<void> {
    this.total = n;
    this.spacer.style.height = this.height + 'px';
    if (!keep) { this.pos = 0; this.box.scrollTop = 0; this.box.scrollLeft = 0; this.win.replaceChildren(); }
    this.pos = Math.min(this.pos, this.maxPos);
    this.sync();
    return this.render();
  }
  private sync(): void {
    this.box.scrollTop = this.scaled ? (this.pos / this.maxPos) * this.maxTop : this.pos;
    this.lastTop = this.box.scrollTop;
  }
  private onScroll(): void {
    const top = this.box.scrollTop, delta = top - this.lastTop;
    if (delta === 0) return;
    this.lastTop = top;
    if (!this.scaled) this.pos = top;
    else {
      // Small moves (wheel, touch) go pixel by pixel. Big jumps (dragging the scrollbar) go to the matching place.
      this.pos = Math.abs(delta) < this.box.clientHeight ? Math.max(0, Math.min(this.maxPos, this.pos + delta)) : (top / this.maxTop) * this.maxPos;
      clearTimeout(this.settle);
      this.settle = window.setTimeout(() => { this.sync(); void this.render(); }, 180);
    }
    void this.render();
  }
  /** Scrolls only when the row is out of view. */
  show(row: number, center = false): Promise<void> {
    const y = row * ROW, h = this.box.clientHeight;
    if (y < this.pos || y + ROW > this.pos + h) {
      this.pos = Math.max(0, Math.min(this.maxPos, center ? y - h / 2 : y < this.pos ? y : y + ROW - h));
      this.sync();
    }
    return this.render();
  }
  async render(): Promise<void> {
    const seq = ++this.seq;
    if (!this.total) { this.win.replaceChildren(); return; }
    const from = Math.max(0, Math.floor(this.pos / ROW) - EXTRA), to = Math.min(this.total, Math.ceil((this.pos + this.box.clientHeight) / ROW) + EXTRA);
    let rows: T[];
    try { rows = await this.fetch(from, to); } catch { return; }
    if (seq !== this.seq) return;
    this.win.style.transform = `translateY(${this.box.scrollTop - (this.pos - from * ROW)}px)`;
    this.win.replaceChildren(...rows.map((r, i) => this.draw(r, from + i)));
  }
}
