// Leave Word partner kit: a tiny stand-in page for check-partner.mjs, so a site's confirm
// window can open and be clicked in Node. Only what a confirm window needs.

export class CheckElement {
  constructor(tag, doc) {
    this.tag = String(tag).toLowerCase();
    this.ownerDocument = doc;
    this.children = [];
    this.handlers = {};
    this.attributes = {};
    this.textContent = "";
    this.className = "";
    this.style = {};
    this.dataset = {};
  }

  append(...nodes) { for (const n of nodes) this.children.push(typeof n === "string" ? Object.assign(new CheckElement("#text", this.ownerDocument), { textContent: n }) : n); }
  appendChild(node) { this.append(node); return node; }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  remove() { /* not tracked */ }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  removeAttribute(k) { delete this.attributes[k]; }
  addEventListener(name, fn) { (this.handlers[name] ||= []).push(fn); }
  removeEventListener(name, fn) { this.handlers[name] = (this.handlers[name] || []).filter((h) => h !== fn); }
  focus() { this.ownerDocument.activeElement = this; }
  closest() { return null; }
  querySelector() { return null; }
  querySelectorAll() { return []; }

  /** Call this element's handlers, as a click would. */
  dispatch(name, event = {}) {
    for (const fn of this.handlers[name] || []) fn({ target: this, preventDefault() {}, stopPropagation() {}, ...event });
  }

  /** Every element below this one, depth first. */
  *walk() {
    for (const c of this.children) {
      yield c;
      if (c.walk) yield* c.walk();
    }
  }
}

export class CheckDocument {
  constructor() {
    this.title = "";
    this.head = new CheckElement("head", this);
    this.body = new CheckElement("body", this);
    this.documentElement = new CheckElement("html", this);
    this.activeElement = this.body;
  }

  createElement(tag) { return new CheckElement(tag, this); }
  createTextNode(text) { return Object.assign(new CheckElement("#text", this), { textContent: text }); }
  getElementById() { return null; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  addEventListener() {}

  /** The buttons on the page, by their text. */
  buttons() {
    const found = new Map();
    for (const el of this.body.walk()) if (el.tag === "button") found.set(String(el.textContent).trim(), el);
    return found;
  }
}

export class CheckStorage {
  constructor() { this.data = new Map(); }
  get length() { return this.data.size; }
  key(i) { return [...this.data.keys()][i] ?? null; }
  getItem(k) { return this.data.has(k) ? this.data.get(k) : null; }
  setItem(k, v) { this.data.set(String(k), String(v)); }
  removeItem(k) { this.data.delete(k); }
  clear() { this.data.clear(); }
  snapshot() { return JSON.stringify([...this.data.entries()].sort()); }
}
