(() => {
  'use strict';
  const config = window.MICOWEB_CONFIG || {};
  if (!config.SUPABASE_URL?.startsWith('https://') || !config.SUPABASE_ANON_KEY || !window.supabase?.createClient) return;
  const db = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
  const $ = selector => document.querySelector(selector);
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const lkr = value => 'LKR ' + Number(value || 0).toLocaleString('en-LK', { maximumFractionDigits: 2 });
  let publishedPlans = [], publishedAddons = [];

  async function loadPageContent() {
    const { data, error } = await db.from('site_content').select('content_key,title,body').eq('published', true);
    if (error) { console.warn('Page content could not be loaded:', error.message); return; }
    (data || []).forEach(item => { const node = document.querySelector(`[data-content=\"${CSS.escape(item.content_key)}\"]`); if (node && item.body) node.textContent = item.body; });
  }
  async function loadSettings() {
    const { data, error } = await db.from('site_settings').select('setting_key,setting_value');
    if (error) { console.warn('Site settings could not be loaded:', error.message); return; }
    const settings = Object.fromEntries((data || []).map(row => [row.setting_key, row.setting_value]));
    $$('[data-setting]').forEach(node => { const key = node.dataset.setting; if (settings[key]) node.textContent = settings[key]; });
    $$('[data-setting-href]').forEach(node => { const key = node.dataset.settingHref, value = settings[key]; if (!value) return; if (key === 'whatsapp') { const number = value.replace(/\D/g, ''); node.href = `https://wa.me/${number}`; } else if (key === 'email') node.href = `mailto:${value}`; else node.href = value; });
  }
  function $$(selector) { return [...document.querySelectorAll(selector)]; }

  async function loadContent() {
    const [servicesResult, projectsResult, plansResult, addonsResult] = await Promise.all([
      db.from('services').select('*').eq('published', true).order('sort_order'),
      db.from('portfolio_projects').select('*').eq('published', true).order('sort_order'),
      db.from('pricing_plans').select('*,services(title)').eq('published', true).order('sort_order'),
      db.from('add_ons').select('*').eq('published', true).order('name')
    ]);
    for (const result of [servicesResult, projectsResult, plansResult, addonsResult]) if (result.error) console.warn('Public content query:', result.error.message);
    const services = servicesResult.data || [], projects = projectsResult.data || []; publishedPlans = plansResult.data || []; publishedAddons = addonsResult.data || [];
    if (services.length) { const list = $('.service-list'); if (list) list.innerHTML = services.map((item, index) => `<article class="service-row"><span class="service-no">${String(index + 1).padStart(2, '0')}</span><div class="service-icon">${escapeHTML(item.icon || '◇')}</div><div class="service-main"><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.short_description || item.description)}</p></div><span class="service-arrow">↗</span></article>`).join(''); }
    if (projects.length) { const grid = $('.work-grid'); if (grid) grid.innerHTML = projects.map(item => `<a class="project magnetic-card" href="${item.live_url ? escapeHTML(item.live_url) : '#contact'}" ${item.live_url ? 'target="_blank" rel="noopener"' : ''}><div class="project-visual public-project-visual" style="${item.cover_image ? `background-image:linear-gradient(#09071155,#09071155),url('${escapeHTML(item.cover_image)}');background-size:cover;background-position:center` : ''}"><span class="project-chip">${escapeHTML(item.project_status || 'PROJECT').toUpperCase()}</span></div><div class="project-info"><div><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.summary || item.category || 'Digital project')}</p></div><span>↗</span></div></a>`).join(''); }
    if (publishedPlans.length) {
      const container = $('#publicPricing');
      const categories = [...new Set(publishedPlans.map(plan => (plan.category || 'Other').trim()).filter(Boolean))];
      const renderCategory = (category) => {
        const visible = publishedPlans.filter(plan => (plan.category || 'Other').trim() === category);
        container.querySelectorAll('[data-pricing-category]').forEach(button => {
          const active = button.dataset.pricingCategory === category;
          button.classList.toggle('active', active);
          button.setAttribute('aria-pressed', String(active));
        });
        const grid = container.querySelector('.public-pricing-grid');
        grid.innerHTML = visible.map((plan, index) => `<article class="public-plan ${plan.featured || index === 1 ? 'featured-plan' : ''}"><span class="plan-service">${escapeHTML(plan.tagline || (plan.featured ? 'Most popular' : (index === 0 ? 'A simple start' : 'For growing teams')))}</span><h3>${escapeHTML(plan.name)}</h3><p>${escapeHTML(plan.description || 'A flexible solution for your business.')}</p><ul>${(Array.isArray(plan.features) ? plan.features : []).map(feature => `<li>${escapeHTML(typeof feature === 'string' ? feature : feature.label || feature.name || 'Included feature')}</li>`).join('')}</ul><a href="#contact" class="plan-link" data-plan="${escapeHTML(plan.name)}" role="button">Select this plan ↗</a></article>`).join('');
      };
      container.innerHTML = `<nav class="pricing-category-tabs" aria-label="Pricing categories">${categories.map((category, index) => `<button type="button" class="pricing-category-btn${index === 0 ? ' active' : ''}" data-pricing-category="${escapeHTML(category)}" aria-pressed="${index === 0 ? 'true' : 'false'}">${escapeHTML(category)}</button>`).join('')}</nav><div class="public-pricing-grid"></div>`;
      container.querySelectorAll('[data-pricing-category]').forEach(button => button.addEventListener('click', () => renderCategory(button.dataset.pricingCategory)));
      renderCategory(categories[0]);
    }
    renderPricingBuilder();
  }

  function renderPricingBuilder() {
    const root = $('#pricingBuilder');
    if (!root || (!publishedPlans.length && !publishedAddons.length)) return;

    root.innerHTML = `
    <div class="builder-card">
      <div class="builder-intro">
        <span class="section-label">BUILD YOUR PACKAGE</span>
        <h3>Make it yours.</h3>
        <p>Choose a plan and optional extras to estimate your investment.</p>
      </div>

      <div class="builder-controls">
        <label>Choose a plan</label>

        <div class="custom-select" id="builderCustomSelect">
          <button type="button" class="select-trigger" aria-expanded="false">
            <span>Select your package</span>
            <span class="arrow">●</span>
          </button>

          <div class="select-options">
            ${publishedPlans.map((plan, index) => `
              <button type="button" data-value="${index}">
                ${escapeHTML(plan.name)}
              </button>
            `).join('')}
          </div>

          <input type="hidden" id="builderPlan" value="">
        </div>

        <div class="builder-addons">
          <span class="builder-label">Optional add-ons</span>
          ${publishedAddons.length
        ? publishedAddons.map((addon, index) => `
                <label class="addon-option">
                  <input type="checkbox" data-addon="${index}">
                  <span>
                    <b>${escapeHTML(addon.name)}</b>
                    <small>${escapeHTML(addon.description || 'Optional extra')}</small>
                  </span>
                  <strong>
                    ${lkr(addon.price)}
                    <small>${escapeHTML(addon.billing_cycle)}</small>
                  </strong>
                </label>
              `).join('')
        : '<p class="builder-empty">No optional add-ons are currently available.</p>'
      }
        </div>

        <div class="builder-total">
          <span>Estimated investment</span>
          <strong id="builderSetup">LKR 0</strong>
          <small id="builderRecurring">Select a plan to calculate your estimate.</small>
        </div>

        <button class="btn btn-primary magnetic" id="builderContinue" type="button">
          Continue with this selection ↗
        </button>
      </div>
    </div>
  `;

    const customSelect = $('#builderCustomSelect');
    const trigger = customSelect.querySelector('.select-trigger');
    const label = trigger.querySelector('span:first-child');
    const hidden = $('#builderPlan');

    // Dropdown open / close
    trigger.addEventListener('click', () => {
      const isOpen = customSelect.classList.toggle('open');
      trigger.setAttribute('aria-expanded', String(isOpen));
    });

    // Select a package
    customSelect.querySelectorAll('.select-options button').forEach(option => {
      option.addEventListener('click', () => {
        hidden.value = option.dataset.value;
        label.textContent = option.textContent.trim();

        customSelect.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');

        hidden.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });

    // Close when clicking outside
    document.addEventListener('click', event => {
      if (!customSelect.contains(event.target)) {
        customSelect.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
      }
    });

    // Calculator
    const update = () => {
      const planIndex = hidden.value;
      const plan = planIndex === '' ? null : publishedPlans[Number(planIndex)];

      let setup = Number(plan?.setup_fee || 0);
      let recurring = Number(plan?.recurring_fee || 0);
      let recurringCycle = plan?.billing_cycle || '';

      $$('[data-addon]').forEach(input => {
        if (!input.checked) return;

        const addon = publishedAddons[Number(input.dataset.addon)];
        if (!addon) return;

        if (addon.billing_cycle === 'one-time') {
          setup += Number(addon.price || 0);
        } else {
          recurring += Number(addon.price || 0);
          recurringCycle = addon.billing_cycle;
        }
      });

      $('#builderSetup').textContent = lkr(setup);

      $('#builderRecurring').textContent = recurring
        ? `${lkr(recurring)} / ${recurringCycle}`
        : 'No recurring fee';
    };

    hidden.addEventListener('change', update);

    $$('[data-addon]').forEach(input => {
      input.addEventListener('change', update);
    });

    // Continue to inquiry form
    $('#builderContinue').addEventListener('click', () => {
      const planIndex = hidden.value;
      const plan = planIndex === '' ? null : publishedPlans[Number(planIndex)];

      if (!plan) {
        trigger.focus();
        customSelect.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
        return;
      }

      const selected = publishedAddons.filter((addon, index) =>
        $(`[data-addon="${index}"]`)?.checked
      );

      const selectedNames = selected.map(addon => addon.name).join(', ');

      const form = $('#publicInquiryForm');
      if (!form) return;

      form.elements.selected_plan.value =
        plan.name + (selectedNames ? ` + ${selectedNames}` : '');

      form.elements.service_name.value =
        plan.services?.title || 'Digital Solutions';

      form.scrollIntoView({ behavior: 'smooth', block: 'center' });

      form.elements.customer_name?.focus({ preventScroll: true });
    });

    update();
  }


  loadSettings().catch(console.warn); loadPageContent().catch(console.warn); loadContent().catch(console.warn);
  $('#publicInquiryForm')?.addEventListener('submit', event => {
    event.preventDefault();

    const form = event.currentTarget;
    const feedback = $('#inquiryFeedback');
    const payload = Object.fromEntries(new FormData(form).entries());

    // Sri Lanka date/time and a unique inquiry reference beginning with MWS.
    const now = new Date();
    const date = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Colombo', day: '2-digit', month: '2-digit', year: 'numeric'
    }).format(now);
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit',
      second: '2-digit', hour12: true
    }).format(now);
    const randomPart = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0');
    const inquiryId = `MWS-${now.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' }).replace(/-/g, '')}-${randomPart}`;

    const message = [
      'Hello MicoWEB SOLUTIONS, I would like to make an inquiry.',
      '',
      `Inquiry ID: ${inquiryId}`,
      `Date: ${date}`,
      `Time: ${time} (Sri Lanka)`,
      '',
      `Name: ${payload.customer_name || ' -'}`,
      `Email: ${payload.email || ' -'}`,
      `Phone / WhatsApp: ${payload.phone || ' -'}`,
      `Company: ${payload.company || ' -'}`,
      `Service: ${payload.service_name || ' -'}`,
      `Package / Tier: ${payload.selected_plan || ' -'}`,
      '',
      'Project details:',
      payload.requirements || '-'
    ].join('\n');

    const whatsappURL = `https://wa.me/94789004618?text=${encodeURIComponent(message)}`;
    feedback.textContent = 'Opening WhatsApp with your inquiry…';

    // Open synchronously from the submit action to avoid popup blockers.
    window.location.href = whatsappURL;
  });
})();


/* Centered plan carousel + reliable active-card tracking. */
(() => {
  const root = document.getElementById('publicPricing');
  if (!root) return;

  let grid = null;
  let raf = 0;
  let resizeObserver = null;

  const updateActiveCard = () => {
    if (!grid) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const cards = [...grid.querySelectorAll('.public-plan')];
      if (!cards.length) return;
      const viewportCenter = grid.getBoundingClientRect().left + grid.clientWidth / 2;
      let nearest = null;
      let nearestDistance = Infinity;

      cards.forEach(card => {
        const rect = card.getBoundingClientRect();
        const distance = Math.abs((rect.left + rect.width / 2) - viewportCenter);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = card;
        }
      });

      cards.forEach(card => {
        const active = card === nearest;
        card.classList.toggle('is-centered', active);
        card.setAttribute('aria-current', active ? 'true' : 'false');
      });
    });
  };

  const centerCard = (card, behavior = 'smooth') => {
    if (!grid || !card) return;
    const left = card.offsetLeft - (grid.clientWidth - card.offsetWidth) / 2;
    grid.scrollTo({ left, behavior });
    updateActiveCard();
  };

  const bindGrid = () => {
    const nextGrid = root.querySelector('.public-pricing-grid');
    if (!nextGrid) return;

    if (grid !== nextGrid) {
      grid = nextGrid;
      grid.addEventListener('scroll', updateActiveCard, { passive: true });
      grid.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch') return;
        grid.dataset.dragStartX = String(event.clientX);
        grid.dataset.dragStartScroll = String(grid.scrollLeft);
        grid.classList.add('is-dragging');
      });
      grid.addEventListener('pointermove', event => {
        if (!grid.classList.contains('is-dragging')) return;
        const dx = event.clientX - Number(grid.dataset.dragStartX || 0);
        if (Math.abs(dx) > 3) grid.scrollLeft = Number(grid.dataset.dragStartScroll || 0) - dx;
      });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type =>
        grid.addEventListener(type, () => grid.classList.remove('is-dragging'))
      );
      if (resizeObserver) resizeObserver.disconnect();
      resizeObserver = new ResizeObserver(updateActiveCard);
      resizeObserver.observe(grid);
    }

    requestAnimationFrame(() => {
      const cards = [...grid.querySelectorAll('.public-plan')];
      if (!cards.length) return;
      const current = cards.find(card => card.classList.contains('is-centered'));
      centerCard(current || cards[Math.floor(cards.length / 2)], 'auto');
      updateActiveCard();
    });
  };

  const observer = new MutationObserver(() => {
    bindGrid();
    updateActiveCard();
  });
  observer.observe(root, { childList: true, subtree: true });
  bindGrid();
  window.addEventListener('resize', updateActiveCard, { passive: true });

  // Selecting a pricing card always fills the inquiry form and moves to it.
  document.addEventListener('click', event => {
    const link = event.target.closest('#publicPricing [data-plan]');
    if (!link) return;
    event.preventDefault();

    const form = document.getElementById('publicInquiryForm');
    if (!form) return;
    const card = link.closest('.public-plan');
    form.elements.selected_plan.value = link.dataset.plan || '';
    form.elements.service_name.value =
      card?.querySelector('.plan-service')?.textContent?.trim() || 'Digital Solutions';

    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => form.elements.customer_name?.focus({ preventScroll: true }), 650);
  });
})();


/* MICOWEB custom right-click quick navigation — initialize after HTML is parsed. */
(() => {
  const initContextMenu = () => {
    const menu = document.getElementById('customContextMenu');
    if (!menu || menu.dataset.contextMenuReady === 'true') return;
    menu.dataset.contextMenuReady = 'true';

    const close = () => {
      menu.hidden = true;
      menu.classList.remove('is-open');
    };

    const open = (x, y) => {
      menu.hidden = false;
      menu.classList.remove('is-open');
      // Reset position first so the measured dimensions are current.
      menu.style.left = '0px';
      menu.style.top = '0px';
      const rect = menu.getBoundingClientRect();
      const pad = 10;
      const left = Math.max(pad, Math.min(x, window.innerWidth - rect.width - pad));
      const top = Math.max(pad, Math.min(y, window.innerHeight - rect.height - pad));
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
      requestAnimationFrame(() => menu.classList.add('is-open'));
    };

    document.addEventListener('contextmenu', event => {
      // Preserve native context menus in editable controls and on browser-native media controls.
      if (event.target.closest('input, textarea, select, [contenteditable="true"], video, audio')) return;
      event.preventDefault();
      open(event.clientX, event.clientY);
    }, true);

    document.addEventListener('pointerdown', event => {
      if (!menu.contains(event.target)) close();
    });
    menu.addEventListener('click', event => {
      if (event.target.closest('a')) close();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' || event.key === 'Tab') close();
    });
    window.addEventListener('scroll', close, { passive: true });
    window.addEventListener('resize', close);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initContextMenu, { once: true });
  } else {
    initContextMenu();
  }
})();
