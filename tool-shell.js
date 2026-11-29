/* Shared light-DOM header: both tools use the same markup and stylesheet. */
(() => {
  'use strict';
  const appRoot = new URL('./', document.currentScript.src);
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  class LivlyToolHeader extends HTMLElement {
    connectedCallback() {
      if (this.firstElementChild) return;
      const active = this.getAttribute('active-tool');
      const header = element('header', 'page-header');
      const brand = element('a', 'brand');
      brand.href = new URL('index.html', appRoot).href;
      const icon = element('img');
      icon.src = new URL('icon.svg', appRoot).href;
      icon.alt = ''; icon.width = 40; icon.height = 40;
      const name = element('span', '', 'LIVLY');
      name.append(element('b', '', 'HPwr & GP planner'));
      brand.append(icon, name);
      const nav = element('nav', 'tool-nav');
      nav.setAttribute('aria-label', '便利ツール');
      for (const [key, title, path] of [['hpwr', 'HPwr調整', 'index.html'], ['gp', 'GP貯金', 'gp/']]) {
        const link = element('a', '', title);
        link.href = new URL(path, appRoot).href;
        if (key === active) link.setAttribute('aria-current', 'page');
        nav.append(link);
      }
      header.append(brand, nav,
        element('p', 'unofficial-badge', '個人制作・非公式ファンツール'),
        element('p', 'eyebrow', '毎日のお世話に、ちょっと便利。'));
      this.append(header);
    }
  }
  customElements.define('livly-tool-header', LivlyToolHeader);
})();
