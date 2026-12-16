{
  // ===== 服務項目 =====
  const services = [
    { t: '自動化搬運系統工程師', d: '派駐半導體廠無塵室，負責自動搬運系統（AMHS）與自動倉儲設備的安裝、調機、異常排除與維修。',
      i: '<rect x="4" y="30" width="40" height="8" rx="4" fill="currentColor"/><rect x="10" y="18" width="12" height="12" fill="#e4002b"/><rect x="26" y="18" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3"/>' },
    { t: '設備安裝與機電配線', d: '機械安裝調整、電氣配線與設備調機作業，支援新廠建置與產線擴充。',
      i: '<circle cx="12" cy="38" r="5" fill="currentColor"/><path d="M12 38 L20 18 L36 14" fill="none" stroke="currentColor" stroke-width="4"/><path d="M36 8 v12 M42 8 v12" stroke="#e4002b" stroke-width="3"/>' },
    { t: '建廠專案人力支援', d: '配合晶圓廠新建與擴廠時程，提供現場工程、施工協調與進度管理人力。',
      i: '<path d="M6 42 V20 L18 12 V20 L30 12 V20 L42 12 V42 Z" fill="none" stroke="currentColor" stroke-width="3"/><rect x="14" y="30" width="8" height="12" fill="#e4002b"/>' },
    { t: '日文翻譯人員', d: '協助日系設備商與現場技術人員溝通，包含無塵室現場口譯與技術文件翻譯。',
      i: '<path d="M6 8 H34 V28 H18 L10 36 V28 H6 Z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M22 20 H42 V36 H38 V42 L32 36 H22 Z" fill="#e4002b"/>' },
    { t: '工安管理人員', d: '負責施工現場的工安巡檢、作業許可與安全宣導，確保工程安全進行。',
      i: '<path d="M8 32 A16 16 0 0 1 40 32 Z" fill="#e4002b"/><rect x="4" y="32" width="40" height="6" fill="currentColor"/><path d="M24 16 V32" stroke="currentColor" stroke-width="3"/>' },
    { t: '新人培訓與駐廠管理', d: '無經驗者可從助理工程師開始培訓，派駐期間提供交通車、勞健保與完整的人員管理。',
      i: '<circle cx="24" cy="14" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M8 42 C8 30 40 30 40 42" fill="none" stroke="currentColor" stroke-width="3"/><path d="M18 34 L24 40 L34 30" fill="none" stroke="#e4002b" stroke-width="3"/>' }
  ];

  // ===== 合作流程 =====
  const steps = [
    { t: '需求確認', d: '了解廠區專案、職缺類型與人數。' },
    { t: '人才招募', d: '招募工程師、技術、翻譯與工安人員。' },
    { t: '培訓上線', d: '教育訓練、無塵室規範與安全講習。' },
    { t: '駐廠管理', d: '派駐期間的出勤、交通與人員管理。' }
  ];

  document.getElementById('serviceGrid').innerHTML = services.map(s =>
    `<article class="svc reveal"><svg viewBox="0 0 48 48" aria-hidden="true">${s.i}</svg><h3>${s.t}</h3><p>${s.d}</p></article>`
  ).join('');

  document.getElementById('steps').innerHTML = steps.map((s, n) =>
    `<li class="reveal"><b>${n + 1}</b><h3>${s.t}</h3><p>${s.d}</p></li>`
  ).join('');

  // ===== 手機版選單 =====
  const menuBtn = document.getElementById('menuBtn');
  const menu = document.getElementById('menu');
  const setMenu = open => {
    menu.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', open);
    menuBtn.setAttribute('aria-label', open ? '關閉選單' : '開啟選單');
  };
  menuBtn.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  // ===== 捲動效果：導覽列陰影、回到頂端按鈕 =====
  const nav = document.querySelector('.nav');
  const toTop = document.getElementById('toTop');
  const onScroll = () => {
    const y = window.scrollY;
    nav.classList.toggle('scrolled', y > 10);
    toTop.classList.toggle('show', y > 600);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ===== 目前所在區塊高亮 =====
  const links = [...menu.querySelectorAll('a')];
  const secObs = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      links.forEach(l => l.classList.toggle('active', l.getAttribute('href') === '#' + en.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main section[id]').forEach(s => secObs.observe(s));

  // ===== 進場動畫 =====
  document.querySelectorAll('.two, .card').forEach(el => el.classList.add('reveal'));
  const revObs = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); revObs.unobserve(en.target); }
    });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach(el => revObs.observe(el));

  // ===== 頁尾年份 =====
  document.getElementById('year').textContent = new Date().getFullYear();
}
