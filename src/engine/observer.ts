import { isReformUi } from './marker';

export type AddedHandler = (added: Element[]) => void;

/**
 * Watches for added elements and hands them over once per animation frame.
 * Ignores REFORM's own UI and style so it can't loop on its own changes.
 */
export class PageObserver {
  private mo: MutationObserver | null = null;
  private pending = new Set<Element>();
  private frame = 0;

  constructor(
    private doc: Document,
    private onAdded: AddedHandler,
    private schedule: (cb: () => void) => number = (cb) => requestAnimationFrame(cb),
  ) {}

  start(): void {
    if (this.mo) return;
    this.mo = new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach((n) => {
          if (n.nodeType === 1 && !isReformUi(n as Element)) this.pending.add(n as Element);
        });
      }
      if (this.pending.size && !this.frame) this.frame = this.schedule(() => this.flush());
    });
    this.mo.observe(this.doc.documentElement, { childList: true, subtree: true });
  }

  flush(): void {
    this.frame = 0;
    const added = Array.from(this.pending).filter((el) => el.isConnected);
    this.pending.clear();
    if (added.length) this.onAdded(added);
  }

  stop(): void {
    this.mo?.disconnect();
    this.mo = null;
    this.pending.clear();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  get running(): boolean {
    return !!this.mo;
  }
}
