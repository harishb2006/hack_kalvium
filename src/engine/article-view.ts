import { isHidden } from '../ai/extractor';
import { ARTICLE_EXCLUDED, type ArticleFigure, type ReaderArticle } from '../ai/reader';
import { UI_ATTR } from './marker';
import articleCss from '../themes/article.css?inline';

export class ArticleView {
  private host: HTMLElement | null = null;

  show(doc: Document, article: ReaderArticle, figures: ArticleFigure[]): void {
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
      const node = doc.createElement(tag);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const content = el('article');
    const intro = el('p', article.intro);
    intro.className = 'intro';
    content.append(el('h1', article.title), intro);
    const usedFigures = new Set<number>();
    for (const section of article.sections) {
      const part = el('section');
      part.append(el('h2', section.heading), ...section.paragraphs.map((paragraph) => el('p', paragraph)));
      for (const index of section.figures ?? []) {
        const source = figures[index - 1];
        if (!source || usedFigures.has(index)) continue;
        usedFigures.add(index);
        const figure = el('figure');
        const img = el('img');
        img.src = source.src;
        img.alt = source.alt;
        img.loading = 'lazy';
        figure.append(img);
        if (source.caption) figure.append(el('figcaption', source.caption));
        part.append(figure);
      }
      content.append(part);
    }
    const footer = el('footer', 'For activities, citations, and the full text, use the original page.');
    content.append(footer);
    this.open(doc, content, 'AI adaptation of the original page');
  }

  showFull(doc: Document, roots: Element[]): boolean {
    const content = doc.createElement('article');
    const semantic = new Set([
      'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'OL', 'UL', 'LI', 'DL', 'DT', 'DD', 'BLOCKQUOTE',
      'FIGURE', 'FIGCAPTION', 'PRE', 'CODE', 'TABLE', 'CAPTION', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD',
      'A', 'EM', 'STRONG', 'B', 'I', 'SMALL', 'SUP', 'SUB', 'ABBR', 'CITE', 'DFN', 'BR', 'HR', 'IMG',
    ]);
    const copy = (node: Node, target: Node) => {
      if (node.nodeType === 3) {
        target.appendChild(doc.createTextNode(node.textContent ?? ''));
        return;
      }
      if (node.nodeType !== 1) return;
      const source = node as Element;
      if (source.matches(ARTICLE_EXCLUDED) || isHidden(source)) return;
      // Strip site layout and attributes. Keep the structure of the actual reading material.
      const lessonShadow = source.closest('.mdx-content') ? source.shadowRoot : null;
      if (lessonShadow) {
        for (const child of lessonShadow.childNodes) copy(child, target);
        return;
      }
      const tag = source.matches('[role="heading"]') ? 'H2'
        : source.matches('[role="paragraph"]') ? 'P' : source.tagName;
      const safeTag = semantic.has(tag) ? tag.toLowerCase() : source.matches('div,section,article,main,header') ? 'div' : null;
      if (!safeTag) {
        for (const child of source.childNodes) copy(child, target);
        return;
      }
      const clean = doc.createElement(safeTag);
      if (safeTag === 'img') {
        const image = source as HTMLImageElement;
        const src = image.currentSrc || image.src;
        if (!/^https?:\/\//i.test(src)) return;
        (clean as HTMLImageElement).src = src;
        clean.setAttribute('alt', image.alt);
        clean.setAttribute('loading', 'lazy');
      }
      if (safeTag === 'a') {
        const href = (source as HTMLAnchorElement).href;
        if (/^https?:\/\//i.test(href)) {
          clean.setAttribute('href', href);
          clean.setAttribute('target', '_blank');
          clean.setAttribute('rel', 'noopener noreferrer');
        }
      }
      for (const child of source.childNodes) copy(child, clean);
      target.appendChild(clean);
    };
    for (const root of roots) {
      if (!root.closest(ARTICLE_EXCLUDED)) copy(root, content);
    }
    if (!content.textContent?.trim() && !content.querySelector('img')) return false;
    if (!content.querySelector('h1')) {
      const title = doc.createElement('h1');
      title.textContent = doc.title || 'Full article';
      content.prepend(title);
    }
    this.open(doc, content, 'Full reading text');
    return true;
  }

  private open(doc: Document, content: HTMLElement, label: string): void {
    this.close();
    const host = doc.createElement('div');
    host.setAttribute(UI_ATTR, 'article-view');
    const shadow = host.attachShadow({ mode: 'open' });
    const dialog = doc.createElement('dialog');
    dialog.setAttribute('aria-label', 'REFORM Article View');
    const bar = doc.createElement('header');
    const brand = doc.createElement('span');
    brand.textContent = 'REFORM Article View';
    const back = doc.createElement('button');
    back.type = 'button';
    back.textContent = 'Back to original';
    back.addEventListener('click', () => this.close());
    bar.append(brand, back);
    const source = doc.createElement('p');
    source.className = 'source';
    source.textContent = label;
    content.prepend(source);
    const style = doc.createElement('style');
    style.textContent = articleCss;
    dialog.append(bar, content);
    dialog.addEventListener('close', () => {
      if (this.host === host) this.close();
    });
    shadow.append(style, dialog);
    (doc.body ?? doc.documentElement).append(host);
    this.host = host;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.open = true;
  }

  close(): void {
    const host = this.host;
    this.host = null;
    host?.shadowRoot?.querySelector('dialog')?.close?.();
    host?.remove();
  }
}
