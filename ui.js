/* Presentation only: no authentication, storage or network operations. */
window.GrailUI = (() => {
  const paths = {
    crown: '<path d="m3 6 5 4 4-7 4 7 5-4-2 14H5Z"/>',
    collection: '<rect x="6" y="5" width="14" height="16" rx="2"/><path d="M16 5V3H3v15h3"/>',
    sets: '<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
    wanted: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4Z"/>',
    profile: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
    arrow: '<path d="m9 5 7 7-7 7"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    scan: '<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5M7 12h10"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function icon(name) {
    return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.collection}</svg>`;
  }
  function coverStyle(set) {
    const name = (set?.name || set?.shortName || '').toLowerCase();
    if (name.includes('wrestlemania')) return 'wrestlemania';
    if (name.includes('cactus')) return 'cactus';
    if (name.includes('sapphire')) return 'sapphire';
    if (name.includes('bape')) return 'bape';
    if (name.includes('finest')) return 'finest';
    if (name.includes('universe')) return 'universe';
    return 'default';
  }
  function setCover(set) {
    return `<div class="set-cover-placeholder" data-cover="${coverStyle(set)}"><div class="cover-top"><span>GRAILROSTER</span><span>${escape(set.year)}</span></div><strong>${escape(set.shortName)}</strong><small>${escape(GrailCategories.get(set.categoryId)?.name || '')} · SET CHECKLIST</small></div>`;
  }
  function cardPlaceholder(card, set) {
    return `<div class="card-placeholder" data-cover="${coverStyle(set)}"><div class="cover-top"><span>${escape(set?.year || '')} · ${escape(GrailCategories.get(set?.categoryId)?.name || '')}</span><span>#${escape(card.number)}</span></div><div class="card-placeholder-name">${escape(card.name)}</div><div class="placeholder-bottom"><span>${escape(card.subset)}</span><small>Image pending</small></div></div>`;
  }
  // Topps' Dec 7 hobby guide states numbering at the subset level. The odds
  // sheet cautions that not every listed subject appears in every parallel.
  const royaltyId = '2026-topps-royalty-wwe';
  const royaltyGuide = 'https://ripped.topps.com/2026-topps-royalty-wwe-hobby-box-guide/';
  const royaltyCollectorGuide = 'https://ripped.topps.com/2026-topps-royalty-wwe-top-cards/';
  const royaltyOdds = 'https://cdn.shopify.com/s/files/1/0662/9749/5709/files/2026_Royalty_WWE_Odds.pdf?v=1796151181';
  const rainbow = 'Purple /50, Blue /25, Gold /10, Green /5, Platinum 1/1';
  const baseRainbow = 'Base /99, Red /75, ' + rainbow;
  const royaltyNumbering = new Map([
    ['BC', baseRainbow],
    ...'RR SR RJ PP RA II SS EA INF IRI RRA RRS TRS SRA FCR'.split(' ').map(code => [code, '/99, ' + rainbow]),
    ...'CA DA TTA FFW WIH SSS'.split(' ').map(code => [code, '/25, Platinum 1/1']),
    ...'SCA DUD CMP TRA NWO LIT TRISH25'.split(' ').map(code => [code, '/10']),
    ...'ITM DSR'.split(' ').map(code => [code, '/25, Green /5, Platinum 1/1']),
    ...'WPA USA WC'.split(' ').map(code => [code, '1/1']),
  ]);
  const footwearOneOfOnes = new Set(['AFA-JC', 'AFA-TR']);

  function royaltyCardNumbering(card) {
    if (card.setId !== royaltyId) return '';
    if (card.subsetCode === 'AFA' && footwearOneOfOnes.has(card.number)) {
      return '<div class="royalty-card-numbering"><dt>Confirmed for this card</dt><dd>Topps lists a 1/1 for this card. Other editions are not verified here.</dd></div>';
    }
    const numbering = royaltyNumbering.get(card.subsetCode);
    return numbering ? `<div class="royalty-card-numbering"><dt>Confirmed numbering for this subset</dt><dd>${escape(numbering)}<small>Not every card is confirmed in every parallel.</small></dd></div>` : '';
  }

  function royaltySetNumbering(set) {
    if (set.id !== royaltyId) return '';
    const entries = set.subsets.filter(subset => royaltyNumbering.has(subset.code))
      .map(subset => `<li><strong>${escape(subset.name)}</strong>: ${escape(royaltyNumbering.get(subset.code))}</li>`).join('');
    return `<details class="royalty-numbering">
      <summary>Topps-confirmed serial numbering</summary>
      <p>Numbering below is by subset. Topps does not guarantee every card appears in every parallel.</p>
      <ul>${entries}<li><strong>Authentic Footwear Relic Autographs</strong>: John Cena (AFA-JC) and The Rock (AFA-TR) have confirmed 1/1s.</li></ul>
      <p>Topps also confirms Liquid Gold 1/1, but the individual Liquid Silver and Gold checklist cards are not verified.</p>
      <p><a href="${royaltyGuide}" target="_blank" rel="noopener noreferrer">Topps Hobby Box guide</a> · <a href="${royaltyCollectorGuide}" target="_blank" rel="noopener noreferrer">Topps collector guide</a> · <a href="${royaltyOdds}" target="_blank" rel="noopener noreferrer">Topps pack odds</a></p>
    </details>`;
  }

  function mountIcons() {
    document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
  }
  return { icon, escape, coverStyle, setCover, cardPlaceholder, mountIcons, royaltyCardNumbering, royaltySetNumbering };
})();
