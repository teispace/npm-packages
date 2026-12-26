/**
 * Equations between the web and Word: MathML (what the editor draws) to
 * Word's own OMML, and OMML back to TeX (what the editor stores). Shapes
 * neither side has a match for keep their content, side by side.
 */

const name = (el: Element) => el.localName.toLowerCase();

/** N-ary operators, which Word sets with their limits. */
const LARGE = /^[∑∏∐∫∬∭∮⋃⋂⨁⨂]$/;

export function mathToOmml(math: Element, escape: (text: string) => string): string {
  const run = (text: string, plain: boolean) =>
    text
      ? `<m:r>${plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${escape(text)}</m:t></m:r>`
      : '';
  const all = (els: Iterable<Element>): string => {
    let out = '';
    const list = Array.from(els);
    for (let i = 0; i < list.length; i++) {
      const el = list[i] as Element;
      const base = el.children[0];
      // An operator with limits takes what follows it as its body.
      if (/^m(sub|sup|under|over)/.test(name(el)) && base && LARGE.test(text(base))) {
        const next = list[i + 1];
        out += nary(el, next ? one(next) : '');
        i++;
      } else out += one(el);
    }
    return out;
  };
  const text = (el: Element) => el.textContent?.trim() ?? '';
  const nary = (el: Element, body: string) => {
    const kind = name(el);
    const [base, a, b] = Array.from(el.children) as [Element, Element?, Element?];
    const upper = /^m(sup|over)$/.test(kind) ? a : b;
    const lower = /^m(sup|over)$/.test(kind) ? undefined : a;
    const hide = (what: string, el?: Element) => (el ? '' : `<m:${what}Hide m:val="1"/>`);
    return `<m:nary><m:naryPr><m:chr m:val="${escape(text(base))}"/><m:limLoc m:val="${kind.includes('under') || kind.includes('over') ? 'undOvr' : 'subSup'}"/>${hide('sub', lower)}${hide('sup', upper)}</m:naryPr><m:sub>${lower ? one(lower) : ''}</m:sub><m:sup>${upper ? one(upper) : ''}</m:sup><m:e>${body}</m:e></m:nary>`;
  };
  const one = (el: Element): string => {
    const kids = Array.from(el.children);
    const at = (i: number) => (kids[i] ? one(kids[i] as Element) : '');
    switch (name(el)) {
      case 'annotation':
      case 'annotation-xml':
      case 'mspace':
      case 'mphantom':
        return '';
      case 'mi':
        // One letter is a variable, set in italics; a word is a name (`sin`).
        return run(text(el), text(el).length > 1 || el.getAttribute('mathvariant') === 'normal');
      case 'mn':
      case 'mo':
        return run(text(el), true);
      case 'mtext':
      case 'ms':
        return run(el.textContent ?? '', true);
      case 'mfrac':
        return `<m:f><m:num>${at(0)}</m:num><m:den>${at(1)}</m:den></m:f>`;
      case 'msqrt':
        return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${all(kids)}</m:e></m:rad>`;
      case 'mroot':
        return `<m:rad><m:deg>${at(1)}</m:deg><m:e>${at(0)}</m:e></m:rad>`;
      case 'msup':
        return `<m:sSup><m:e>${at(0)}</m:e><m:sup>${at(1)}</m:sup></m:sSup>`;
      case 'msub':
        return `<m:sSub><m:e>${at(0)}</m:e><m:sub>${at(1)}</m:sub></m:sSub>`;
      case 'msubsup':
        return `<m:sSubSup><m:e>${at(0)}</m:e><m:sub>${at(1)}</m:sub><m:sup>${at(2)}</m:sup></m:sSubSup>`;
      case 'munder':
        return `<m:limLow><m:e>${at(0)}</m:e><m:lim>${at(1)}</m:lim></m:limLow>`;
      case 'mover': {
        const mark = kids[1] ? text(kids[1]) : '';
        // A single mark over its base is an accent: a hat, a bar, an arrow.
        return kids[1] && name(kids[1]) === 'mo' && mark.length === 1
          ? `<m:acc><m:accPr><m:chr m:val="${escape(ACCENTS[mark] ?? mark)}"/></m:accPr><m:e>${at(0)}</m:e></m:acc>`
          : `<m:limUpp><m:e>${at(0)}</m:e><m:lim>${at(1)}</m:lim></m:limUpp>`;
      }
      case 'munderover':
        return `<m:limUpp><m:e><m:limLow><m:e>${at(0)}</m:e><m:lim>${at(1)}</m:lim></m:limLow></m:e><m:lim>${at(2)}</m:lim></m:limUpp>`;
      case 'mtable':
        return `<m:m>${kids.map((row) => `<m:mr>${Array.from(row.children, (cell) => `<m:e>${all(cell.children)}</m:e>`).join('')}</m:mr>`).join('')}</m:m>`;
      default:
        return kids.length > 0 ? all(kids) : run(text(el), true);
    }
  };
  return all(math.children);
}

/** Marks as Word names them: the combining character. */
const ACCENTS: Record<string, string> = {
  '^': '\u0302',
  ˆ: '\u0302',
  '~': '\u0303',
  '˜': '\u0303',
  ˉ: '\u0305',
  '¯': '\u0305',
  '‾': '\u0305',
  '→': '\u20D7',
  '⃗': '\u20D7',
  '˙': '\u0307',
  '¨': '\u0308',
};

const TEX_ACCENTS: Record<string, string> = {
  '\u0302': 'hat',
  '\u0303': 'tilde',
  '\u0304': 'bar',
  '\u0305': 'bar',
  '\u20D7': 'vec',
  '\u0307': 'dot',
  '\u0308': 'ddot',
};

const NARY: Record<string, string> = {
  '∑': '\\sum',
  '∏': '\\prod',
  '∐': '\\coprod',
  '∫': '\\int',
  '∬': '\\iint',
  '∭': '\\iiint',
  '∮': '\\oint',
  '⋃': '\\bigcup',
  '⋂': '\\bigcap',
};

/** Word's equation as TeX. */
export function ommlToTex(math: Element): string {
  const child = (el: Element, tag: string) =>
    Array.from(el.children).find((kid) => name(kid) === tag.toLowerCase());
  const part = (el: Element, tag: string) => {
    const found = child(el, tag);
    return found ? all(found) : '';
  };
  /** A setting in the element's own properties; `null` when it is not there. */
  const setting = (el: Element, tag: string): string | null => {
    const props = Array.from(el.children).find((kid) => name(kid).endsWith('pr'));
    const found = props && child(props, tag);
    if (!found) return null;
    return Array.from(found.attributes).find((a) => a.localName === 'val')?.value ?? '1';
  };
  const all = (el: Element): string => Array.from(el.children, one).join('');
  const one = (el: Element): string => {
    const e = () => part(el, 'e');
    switch (name(el)) {
      case 'r': {
        const value = Array.from(el.children)
          .filter((kid) => name(kid) === 't')
          .map((kid) => kid.textContent ?? '')
          .join('');
        // Characters TeX reads as commands.
        const safe = value.replace(/[\\{}$&#%_^~]/g, (c) =>
          c === '\\' ? '\\backslash ' : c === '^' || c === '~' ? `\\text{\\${c}{}}` : `\\${c}`,
        );
        if (setting(el, 'nor') !== null) return `\\text{${safe}}`;
        return /^[a-z]{2,}$/i.test(value) && setting(el, 'sty') === 'p'
          ? /^(sin|cos|tan|log|ln|lim|max|min|exp|det|gcd|sup|inf|cot|sec|csc)$/.test(value)
            ? `\\${value} `
            : `\\mathrm{${value}}`
          : safe;
      }
      case 'f':
        return `\\frac{${part(el, 'num')}}{${part(el, 'den')}}`;
      case 'rad': {
        const degree = part(el, 'deg');
        return degree ? `\\sqrt[${degree}]{${e()}}` : `\\sqrt{${e()}}`;
      }
      case 'ssup':
        return `{${e()}}^{${part(el, 'sup')}}`;
      case 'ssub':
        return `{${e()}}_{${part(el, 'sub')}}`;
      case 'ssubsup':
        return `{${e()}}_{${part(el, 'sub')}}^{${part(el, 'sup')}}`;
      case 'nary': {
        const lower = part(el, 'sub');
        const upper = part(el, 'sup');
        const sign = setting(el, 'chr') ?? '∫';
        return `${NARY[sign] ?? sign}${lower && `_{${lower}}`}${upper && `^{${upper}}`} ${e()}`;
      }
      case 'acc': {
        const mark = TEX_ACCENTS[setting(el, 'chr') ?? '\u0302'];
        return mark ? `\\${mark}{${e()}}` : e();
      }
      case 'bar':
        return `${setting(el, 'pos') === 'top' ? '\\overline' : '\\underline'}{${e()}}`;
      case 'limlow':
        return `\\underset{${part(el, 'lim')}}{${e()}}`;
      case 'limupp':
        return `\\overset{${part(el, 'lim')}}{${e()}}`;
      case 'd': {
        const open = setting(el, 'begChr') ?? '(';
        const close = setting(el, 'endChr') ?? ')';
        const sign = (c: string) => (c === '' ? '.' : /[{}]/.test(c) ? `\\${c}` : c);
        const inner = Array.from(el.children).filter((kid) => name(kid) === 'e');
        return `\\left${sign(open)}${inner.map(all).join(setting(el, 'sepChr') ?? '|')}\\right${sign(close)}`;
      }
      case 'm': {
        const rows = Array.from(el.children).filter((kid) => name(kid) === 'mr');
        const cells = rows.map((row) => Array.from(row.children, all).join(' & '));
        return `\\begin{matrix}${cells.join(' \\\\ ')}\\end{matrix}`;
      }
      default:
        return name(el).endsWith('pr') ? '' : all(el);
    }
  };
  return all(math).trim();
}
