import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Loads markup into the global happy-dom document (scripts are not executed). */
export function setPage(html: string): Document {
  const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  const head = html.match(/<head[^>]*>([\s\S]*)<\/head>/i)?.[1] ?? '';
  document.documentElement.getAttributeNames().forEach((a) => document.documentElement.removeAttribute(a));
  document.head.innerHTML = head;
  document.body.innerHTML = body.replace(/<script[\s\S]*?<\/script>/gi, '');
  return document;
}

export function testSiteHtml(): string {
  return readFileSync(resolve(process.cwd(), 'test-site/index.html'), 'utf8');
}

export const ARTICLE_FIXTURE = `
  <header><nav><a href="/">Home</a><a href="/docs">Docs</a></nav></header>
  <div id="wrap">
    <div id="sidebar"><aside><p>Related links that are short.</p></aside></div>
    <div id="post">
      <h1>Title of the article</h1>
      <p>${'Paragraph one has plenty of meaningful article text in it. '.repeat(6)}</p>
      <h2>Section</h2>
      <p>${'Paragraph two continues the explanation with more words. '.repeat(6)}</p>
      <pre><code>const x = 1;</code></pre>
      <table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td>2</td></tr></table>
      <blockquote>Quoted wisdom.</blockquote>
      <div class="warning">Careful!</div>
      <p>Click <a href="/next">next</a> or <button>Submit</button> <input type="text" value="secret-value"></p>
    </div>
  </div>`;
