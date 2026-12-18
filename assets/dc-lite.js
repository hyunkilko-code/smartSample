/*
 * dc-lite.js — 시안 HTML(<x-dc> 템플릿)을 정적 사이트에서 그려 주는 작은 런타임.
 * 지원: {{값}} 치환, <sc-if value>, <sc-for list as>, <dc-import name ...props>,
 *       onClick 등 on* 이벤트, state/setState/props, <helmet> 내용을 <head>로 이동.
 */
(function () {
  'use strict';

  class DCLogic {
    constructor(props) {
      this.props = props || {};
      this.state = {};
    }
    setState(patch) {
      this.state = Object.assign({}, this.state, typeof patch === 'function' ? patch(this.state) : patch);
      if (this.__rerender) this.__rerender();
    }
    renderVals() { return {}; }
  }

  const defs = {};          // 컴포넌트 이름 → { template, Cls }
  const helmetDone = {};    // head에 넣은 helmet

  function parseDef(doc, name) {
    const tpl = doc.querySelector('x-dc');
    const helmet = tpl.querySelector('helmet');
    if (helmet) {
      if (!helmetDone[name]) {
        helmetDone[name] = true;
        Array.from(helmet.childNodes).forEach(n => document.head.appendChild(document.importNode(n, true)));
      }
      helmet.remove();
    }
    const sc = doc.querySelector('script[data-dc-script]');
    const src = sc ? sc.textContent : 'class Component extends DCLogic { renderVals(){ return {}; } }';
    const Cls = new Function('DCLogic', src + '\n;return Component;')(DCLogic);
    let defaults = {};
    try {
      const p = JSON.parse((sc && sc.getAttribute('data-props')) || '{}');
      Object.keys(p).forEach(k => { if (k[0] !== '$' && p[k] && 'default' in p[k]) defaults[k] = p[k].default; });
    } catch (e) { /* ignore */ }
    return { template: tpl, Cls, defaults };
  }

  async function loadDef(name) {
    if (defs[name]) return defs[name];
    const res = await fetch('components/' + name + '.html');
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    defs[name] = parseDef(doc, name);
    return defs[name];
  }

  function lookup(scope, expr) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    let v = scope;
    for (const part of expr.split('.')) {
      if (v == null) return undefined;
      v = v[part];
    }
    return v;
  }

  const WHOLE = /^\s*\{\{([^}]+)\}\}\s*$/;
  const ANY = /\{\{([^}]+)\}\}/g;

  function evalAttr(raw, scope) {
    const m = raw.match(WHOLE);
    if (m) return lookup(scope, m[1]);
    return raw.replace(ANY, (_, e) => { const v = lookup(scope, e); return v == null ? '' : String(v); });
  }

  // 컴포넌트 인스턴스
  class Instance {
    constructor(def, props, host) {
      this.def = def;
      this.host = host;
      this.logic = new def.Cls(Object.assign({}, def.defaults, props));
      this.logic.__rerender = () => this.render();
      this.children = [];   // dc-import 순서대로 재사용
    }
    render() {
      const vals = this.logic.renderVals() || {};
      const scope = Object.assign({}, this.logic.props, vals);
      this.importIdx = 0;
      const frag = document.createDocumentFragment();
      this.renderChildren(this.def.template, scope, frag);
      this.host.replaceChildren(frag);
    }
    renderChildren(node, scope, out) {
      node.childNodes.forEach(c => this.renderNode(c, scope, out));
    }
    renderNode(n, scope, out) {
      if (n.nodeType === 3) {
        const t = n.nodeValue;
        out.appendChild(document.createTextNode(t.indexOf('{{') < 0 ? t : evalAttr(t, scope) ?? ''));
        return;
      }
      if (n.nodeType !== 1) return;
      const tag = n.localName;
      if (tag === 'helmet' || tag === 'script') return;
      if (tag === 'sc-if') {
        if (evalAttr(n.getAttribute('value') || '', scope)) this.renderChildren(n, scope, out);
        return;
      }
      if (tag === 'sc-for') {
        const list = evalAttr(n.getAttribute('list') || '', scope) || [];
        const as = n.getAttribute('as') || 'item';
        list.forEach((item, i) => {
          const s = Object.assign({}, scope, { [as]: item, $index: i });
          this.renderChildren(n, s, out);
        });
        return;
      }
      if (tag === 'dc-import') {
        const props = {};
        Array.from(n.attributes).forEach(a => {
          if (a.name === 'name' || a.name.startsWith('hint-')) return;
          props[a.name] = evalAttr(a.value, scope);
        });
        const idx = this.importIdx++;
        let child = this.children[idx];
        if (!child) {
          const host = document.createElement('div');
          host.style.display = 'contents';
          host.setAttribute('data-dc', n.getAttribute('name'));
          child = this.children[idx] = { host, inst: null };
          loadDef(n.getAttribute('name')).then(def => {
            child.inst = new Instance(def, props, host);
            child.inst.render();
          });
        } else if (child.inst) {
          child.inst.logic.props = Object.assign({}, child.inst.def.defaults, props);
          child.inst.render();
        }
        out.appendChild(child.host);
        return;
      }
      const el = n.cloneNode(false);
      Array.from(n.attributes).forEach(a => {
        if (a.value.indexOf('{{') < 0) return;
        const v = evalAttr(a.value, scope);
        if (/^on[a-z]/i.test(a.name)) {
          el.removeAttribute(a.name);
          if (typeof v === 'function') el.addEventListener(a.name.slice(2).toLowerCase(), v);
        } else if (v === undefined || v === null) {
          el.removeAttribute(a.name);
        } else {
          el.setAttribute(a.name, String(v));
        }
      });
      this.renderChildren(n.content || n, scope, el);
      out.appendChild(el);
    }
  }

  function boot() {
    const tpl = document.querySelector('x-dc');
    if (!tpl) return;
    const def = parseDef(document, '__page__');
    const host = document.createElement('div');
    host.style.display = 'contents';
    tpl.replaceWith(host);
    def.template = tpl;
    new Instance(def, {}, host).render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
