(function () {
  const demos = {
    admin: {
      eyebrow: 'Admin portal · Local Preview',
      title: 'Platform overview',
      description: 'Explore sample admin workflows. Decisions and account records are simulated in this browser only.',
      activityTitle: 'Sample platform activity',
      activities: [
        'Retail pharmacy application · Madurai · Awaiting sample review',
        'Distributor catalogue updated · Coimbatore · Sample event',
        'New marketplace listing · Chennai · Sample event'
      ],
      capabilitiesTitle: 'Admin workflows',
      capabilities: ['Review and approve sample accounts', 'Review sample KYC documents', 'Inspect reporting, plans, and audit history'],
      metrics: [
        ['Pending approvals', '8', 'Illustrative count'],
        ['Approved distributors', '84', 'Illustrative count'],
        ['Retail pharmacies', '326', 'Illustrative count'],
        ['Catalogue listings', '1,240', 'Illustrative count'],
        ['Open enquiries', '37', 'Illustrative count'],
        ['Monthly revenue', 'Sample', 'No financial data']
      ],
      views: [
        ['overview', 'Overview'], ['accounts', 'Accounts'], ['approvals', 'Approvals'],
        ['kyc', 'KYC review'], ['revenue', 'Revenue'], ['plans', 'Plans'], ['audit', 'Audit log'],
        ['search', 'Search'], ['coverage', 'Map']
      ]
    },
    supplier: {
      eyebrow: 'Dealer portal · Local Preview',
      title: 'Distributor dashboard',
      description: 'Explore the distributor journey: catalogue, retailer enquiries, account documents, and plans. All records are fictional.',
      activityTitle: 'Sample distributor activity',
      activities: [
        'Retailer enquiry · Paracetamol 650 · Sample',
        'Catalogue listing updated · Amoxicillin 500 · Sample',
        'Subscription status · Growth plan · Sample'
      ],
      capabilitiesTitle: 'Distributor workflows',
      capabilities: ['Manage catalogue items and stock', 'Review and respond to retailer enquiries', 'Review KYC status and subscription plans'],
      metrics: [
        ['Active medicine listings', '128', 'Illustrative count'],
        ['New enquiries', '6', 'Illustrative count'],
        ['Total enquiries', '24', 'Illustrative count'],
        ['Subscription plan', 'Growth', 'Sample status']
      ],
      views: [
        ['overview', 'Overview'], ['catalogue', 'Catalogue'], ['enquiries', 'Enquiries'],
        ['kyc', 'KYC documents'], ['plans', 'Plans'], ['search', 'Search'], ['coverage', 'Map']
      ]
    },
    medical_shop: {
      eyebrow: 'Retailer portal · Local Preview',
      title: 'Retailer dashboard',
      description: 'Explore the retailer journey: find medicine offers, compare distributors, send sample enquiries, and review account information.',
      activityTitle: 'Sample retailer activity',
      activities: [
        'Supplier comparison · Telmisartan 40 · Sample',
        'Enquiry status · Awaiting supplier response · Sample',
        'Account documents · Manual review status · Sample'
      ],
      capabilitiesTitle: 'Retailer workflows',
      capabilities: ['Search and compare sample supplier listings', 'Send a simulated enquiry and follow its status', 'Review sample account, KYC, and plan information'],
      metrics: [
        ['Supplier listings to compare', '12', 'Illustrative count'],
        ['Open enquiries', '3', 'Illustrative count'],
        ['Saved comparisons', '5', 'Illustrative count'],
        ['Account status', 'Preview', 'No account connected']
      ],
      views: [
        ['overview', 'Overview'], ['search', 'Search & compare'], ['enquiries', 'My enquiries'],
        ['coverage', 'Map'], ['kyc', 'KYC documents'], ['plans', 'Plans']
      ]
    }
  };

  const searchParams = new URLSearchParams(location.search);
  const role = searchParams.get('role');
  const demo = Object.prototype.hasOwnProperty.call(demos, role) ? demos[role] : null;
  const content = document.getElementById('demo-content');
  const error = document.getElementById('demo-error');
  if (!demo) {
    if (searchParams.has('role')) error.hidden = false;
    return;
  }

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const nav = document.getElementById('demo-workflow-nav');
  const view = document.getElementById('demo-workflow-view');
  const feedback = document.getElementById('demo-feedback');
  const state = {
    selectedView: new URLSearchParams(location.search).get('view') || 'overview',
    selectedOffer: null,
    searchTerm: '',
    accounts: [
      { id: 'a1', name: 'Meenakshi Medicals', role: 'Retailer', city: 'Madurai', status: 'Pending' },
      { id: 'a2', name: 'Southern Lifecare', role: 'Distributor', city: 'Coimbatore', status: 'Approved' },
      { id: 'a3', name: 'CityCare Pharmacy', role: 'Retailer', city: 'Chennai', status: 'Pending' }
    ],
    documents: [
      { id: 'd1', owner: 'Southern Lifecare', type: 'Wholesale drug licence', status: 'Pending review' },
      { id: 'd2', owner: 'Meenakshi Medicals', type: 'GST certificate', status: 'Pending review' }
    ],
    catalogue: [
      { name: 'Paracetamol 650 mg Tablet', composition: 'Paracetamol', price: 18.4, stock: 'In stock' },
      { name: 'Amoxicillin 500 mg Capsule', composition: 'Amoxicillin', price: 72, stock: 'Low stock' }
    ],
    supplierEnquiries: [
      { id: 'e1', shop: 'Meenakshi Medicals', medicine: 'Paracetamol 650 mg', quantity: 20, status: 'New', response: '' },
      { id: 'e2', shop: 'CityCare Pharmacy', medicine: 'Telmisartan 40 mg', quantity: 10, status: 'New', response: '' }
    ],
    retailerEnquiries: [
      { medicine: 'Telmisartan 40 mg Tablet', supplier: 'Southern Lifecare', quantity: 10, status: 'Quoted', response: 'Sample quote: ₹42.00 per strip, subject to confirmation.' }
    ],
    plan: 'Growth'
  };
  const demoStateKey = 'connect-pharma-demo-state-v1';
  const offers = [
    { id: 'o1', name: 'Southern Lifecare', city: 'Coimbatore', medicine: 'Paracetamol 650 mg Tablet', price: 18.4, pack: 'Strip of 15', stock: 'In stock', distance: 18 },
    { id: 'o2', name: 'HealthBridge Distributors', city: 'Madurai', medicine: 'Paracetamol 650 mg Tablet', price: 19.2, pack: 'Strip of 15', stock: 'In stock', distance: 9 },
    { id: 'o3', name: 'Southern Lifecare', city: 'Coimbatore', medicine: 'Telmisartan 40 mg Tablet', price: 42, pack: 'Strip of 10', stock: 'Low stock', distance: 18 }
  ];

  function restoreDemoState() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(demoStateKey) || 'null');
      if (!saved || typeof saved !== 'object') return;
      ['accounts', 'documents', 'catalogue', 'supplierEnquiries', 'retailerEnquiries'].forEach((key) => {
        if (Array.isArray(saved[key])) state[key] = saved[key];
      });
      if (typeof saved.plan === 'string') state.plan = saved.plan;
    } catch (error) {
      console.warn('Could not restore this browser session’s local preview state:', error);
    }
  }

  function saveDemoState() {
    try {
      sessionStorage.setItem(demoStateKey, JSON.stringify({
        accounts: state.accounts,
        documents: state.documents,
        catalogue: state.catalogue,
        supplierEnquiries: state.supplierEnquiries,
        retailerEnquiries: state.retailerEnquiries,
        plan: state.plan
      }));
    } catch (error) {
      console.warn('Could not save this browser session’s local preview state:', error);
    }
  }

  function showFeedback(message, type = 'ok') {
    feedback.textContent = message;
    feedback.className = `notice ${type} mt-4`;
    feedback.hidden = false;
  }

  function panel(title, body) {
    return `<section class="card overflow-hidden">
      <div class="border-b bg-slate-50 px-5 py-4 sm:px-6"><h2 class="text-xl font-semibold text-slate-900">${title}</h2></div>
      <div class="p-5 sm:p-6">${body}</div>
    </section>`;
  }

  function rowsTable(headers, rows) {
    return `<div class="table-wrap"><table class="data-table"><thead><tr>${headers.map((header) => `<th>${header}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function overviewHtml() {
    const shortcuts = demo.views.filter(([id]) => id !== 'overview').map(([id, label]) =>
      `<button class="btn btn-secondary justify-center" type="button" data-demo-view="${id}">Open ${label}</button>`
    ).join('');
    return `<div class="grid gap-6 lg:grid-cols-2">
      ${panel('Start a sample workflow', `<p class="mb-5 text-sm leading-6 text-slate-600">Choose a portal task below. Actions update fictional preview state only and are not saved to the platform.</p><div class="grid gap-3 sm:grid-cols-2">${shortcuts}</div>`)}
      ${panel('Sample activity', `<ul class="cp-demo-list">${demo.activities.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`)}
    </div>`;
  }

  function adminAccounts() {
    const rows = state.accounts.map((account) => `<tr>
      <td class="font-medium">${esc(account.name)}</td><td>${esc(account.role)}</td><td>${esc(account.city)}</td>
      <td><span class="badge ${account.status === 'Approved' ? 'green' : 'amber'}">${esc(account.status)}</span></td>
      <td>${account.status === 'Pending' ? `<button class="btn btn-secondary btn-sm" type="button" data-approve-account="${account.id}">Approve sample</button>` : '—'}</td>
    </tr>`).join('');
    return panel('Account management', `<p class="mb-4 text-sm text-slate-600">Review sample retailer and distributor account statuses.</p>${rowsTable(['Business', 'Role', 'City', 'Status', 'Sample action'], rows)}`);
  }

  function adminApprovals() {
    const pending = state.accounts.filter((account) => account.status === 'Pending');
    const body = pending.length
      ? `<div class="grid gap-4">${pending.map((account) => `<form class="card p-5" data-demo-form="admin-approval" data-id="${account.id}">
          <p class="font-semibold text-slate-900">${esc(account.name)}</p><p class="text-sm text-slate-600">${esc(account.role)} · ${esc(account.city)} · Pending sample review</p>
          <label class="field-label mt-4">Approval reason<input class="form-control" name="reason" required maxlength="200" value="Sample review completed" /></label>
          <button class="btn btn-success btn-sm mt-4" type="submit">Approve sample account</button>
        </form>`).join('')}</div>`
      : '<p class="text-sm text-slate-600">All sample accounts have been reviewed.</p>';
    return panel('Pending account approvals', `${body}<p class="mt-4 text-xs text-slate-500">This action changes only the sample state shown in this browser.</p>`);
  }

  function adminKyc() {
    const body = state.documents.map((document) => `<form class="card p-5" data-demo-form="admin-kyc" data-id="${document.id}">
      <p class="page-eyebrow">${esc(document.owner)}</p><h3 class="font-semibold text-slate-900">${esc(document.type)}</h3>
      <p class="mt-1 text-sm text-slate-600">Status: ${esc(document.status)} · Fictional document; no file is available.</p>
      ${document.status === 'Pending review' ? `<label class="field-label mt-4">Review reason<input class="form-control" name="reason" required value="Sample document review" /></label>
        <div class="mt-4 flex flex-wrap gap-2"><button class="btn btn-success btn-sm" name="decision" value="Approved" type="submit">Approve sample</button><button class="btn btn-secondary btn-sm" name="decision" value="Rejected" type="submit">Reject sample</button></div>` : ''}
    </form>`).join('');
    return panel('KYC document review', `<div class="grid gap-4">${body}</div><p class="mt-4 text-xs text-slate-500">No identity documents or private files are shown in this preview.</p>`);
  }

  function adminRevenue() {
    return panel('Revenue reporting', `<p class="text-sm text-slate-600">Illustrative reporting period · Current month</p>
      <p class="cp-demo-metric-value">Sample only</p><p class="mt-2 text-sm text-slate-600">No payment provider or financial records are connected to the preview.</p>
      ${rowsTable(['Period', 'Settled payments', 'Gross total'], '<tr><td>This month</td><td>Illustrative</td><td>Not displayed</td></tr><tr><td>Last month</td><td>Illustrative</td><td>Not displayed</td></tr>')}`);
  }

  function adminPlans() {
    return panel('Subscription plan oversight', `<div class="grid gap-4 sm:grid-cols-3">${[
      ['Starter', 'Sample tier', 'Up to 50 active SKUs'],
      ['Growth', 'Sample tier', 'Up to 250 active SKUs'],
      ['Enterprise', 'Sample tier', 'Custom catalogue limit']
    ].map(([name, label, detail]) => `<article class="card p-5"><p class="page-eyebrow">${label}</p><h3 class="text-lg font-bold text-brand-navy">${name}</h3><p class="mt-2 text-sm text-slate-600">${detail}</p><span class="badge slate mt-4">Preview</span></article>`).join('')}</div>`);
  }

  function adminAudit() {
    return panel('Sample audit log', rowsTable(['Event', 'Actor', 'Result'], [
      '<tr><td>Retailer account submitted</td><td>Sample applicant</td><td>Pending review</td></tr>',
      '<tr><td>Distributor catalogue updated</td><td>Sample distributor</td><td>Completed</td></tr>',
      '<tr><td>Subscription renewed</td><td>Sample system event</td><td>Illustrative</td></tr>'
    ].join('')));
  }

  function catalogueView() {
    const rows = state.catalogue.map((item, index) => `<tr><td class="font-medium">${esc(item.name)}</td><td>${esc(item.composition)}</td>
      <td>₹${Number(item.price).toFixed(2)}</td><td><span class="badge ${item.stock === 'In stock' ? 'green' : 'amber'}">${esc(item.stock)}</span></td>
      <td><button class="btn btn-secondary btn-sm" type="button" data-stock-index="${index}">Toggle stock</button></td></tr>`).join('');
    return `<div class="grid gap-6">${panel('Add a catalogue item', `<form class="grid gap-4 sm:grid-cols-3" data-demo-form="catalogue-add">
      <label class="field-label">Medicine name<input class="form-control" name="name" required value="Cetirizine 10 mg Tablet" /></label>
      <label class="field-label">Composition<input class="form-control" name="composition" required value="Cetirizine" /></label>
      <label class="field-label">Sample selling price (₹)<input class="form-control" name="price" type="number" min="0.01" step="0.01" required value="24.50" /></label>
      <div class="sm:col-span-3"><button class="btn btn-primary" type="submit">Add sample listing</button></div>
    </form>`)}${panel('Your sample catalogue', rowsTable(['Medicine', 'Composition', 'Price', 'Stock', 'Sample action'], rows))}</div>`;
  }

  function supplierEnquiries() {
    const rows = state.supplierEnquiries.map((enquiry) => `<article class="card p-5">
      <div class="flex flex-wrap items-start justify-between gap-3"><div><p class="font-semibold text-slate-900">${esc(enquiry.shop)}</p><p class="text-sm text-slate-600">${esc(enquiry.medicine)} · Quantity ${enquiry.quantity}</p></div>
      <span class="badge ${enquiry.status === 'New' ? 'blue' : 'green'}">${esc(enquiry.status)}</span></div>
      ${enquiry.response ? `<p class="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-slate-700">${esc(enquiry.response)}</p>` : `<form class="mt-4 grid gap-3" data-demo-form="supplier-reply" data-id="${enquiry.id}">
        <label class="field-label">Draft a quote response<textarea class="form-control" name="response" required rows="3">Sample quote and delivery details</textarea></label>
        <button class="btn btn-primary btn-sm w-fit" type="submit">Send sample response</button></form>`}
    </article>`).join('');
    return panel('Retailer enquiry pipeline', `<div class="grid gap-4">${rows}</div><p class="mt-4 text-xs text-slate-500">Replies are simulated and visible only in this local preview session.</p>`);
  }

  function accountView(roleLabel) {
    return `<div class="grid gap-6 sm:grid-cols-2">
      ${panel('Business profile', `<dl class="grid gap-3 text-sm"><div><dt class="text-slate-500">Account type</dt><dd class="font-semibold">${roleLabel}</dd></div><div><dt class="text-slate-500">Account status</dt><dd><span class="badge amber">Sample · review pending</span></dd></div><div><dt class="text-slate-500">Business location</dt><dd class="font-semibold">Tamil Nadu · Sample</dd></div></dl>`)}
      ${panel('Verification documents', `<ul class="cp-demo-list"><li>Business drug licence · Sample status: Pending review</li><li>GST certificate · Sample status: Not submitted</li></ul><p class="mt-4 text-sm text-slate-600">Document upload is disabled in this local preview.</p>`)}
    </div>`;
  }

  function plansView() {
    return panel('Subscription plans', `<p class="mb-5 text-sm text-slate-600">Choose a plan to preview the subscription step. No checkout or payment will be started.</p>
      <div class="grid gap-4 sm:grid-cols-3">${[
        ['Starter', '50 active SKUs', '₹0 sample'],
        ['Growth', '250 active SKUs', 'Sample plan'],
        ['Enterprise', 'Custom limits', 'Contact sales']
      ].map(([name, detail, price]) => `<article class="card p-5"><p class="page-eyebrow">${esc(price)}</p><h3 class="text-lg font-bold text-brand-navy">${esc(name)}</h3><p class="mt-2 text-sm text-slate-600">${esc(detail)}</p><button class="btn btn-secondary btn-sm mt-4" type="button" data-plan="${esc(name)}">Preview ${esc(name)}</button></article>`).join('')}</div>
      <p class="mt-5 text-sm text-slate-600" id="demo-current-plan">Current sample plan: ${esc(state.plan)}</p>`);
  }

  function retailerSearch() {
    const canEnquire = role === 'medical_shop';
    const term = state.searchTerm.trim().toLowerCase();
    const matches = offers.filter((offer) => offer.medicine.toLowerCase().includes(term) || offer.name.toLowerCase().includes(term));
    const rows = matches.map((offer) => `<tr><td class="font-medium">${esc(offer.medicine)}<div class="text-xs text-slate-500">Sample listing</div></td>
      <td>${esc(offer.name)}<div class="text-xs text-slate-500">${esc(offer.city)}</div></td><td>${esc(offer.pack)}</td>
      <td>${offer.distance} km</td><td><span class="badge ${offer.stock === 'In stock' ? 'green' : 'amber'}">${esc(offer.stock)}</span></td>
      <td>₹${offer.price.toFixed(2)}</td><td>${canEnquire ? `<button class="btn btn-primary btn-sm" type="button" data-enquire="${offer.id}">${state.selectedOffer === offer.id ? 'Cancel' : 'Enquire'}</button>
      ${state.selectedOffer === offer.id ? `<form class="mt-3 grid gap-2" data-demo-form="retailer-enquiry" data-id="${offer.id}">
        <label class="field-label">Quantity<input class="form-control" name="quantity" type="number" min="1" value="1" required /></label>
        <label class="field-label">Message<textarea class="form-control" name="message" rows="2">Please confirm sample availability.</textarea></label>
        <button class="btn btn-primary btn-sm" type="submit">Send sample enquiry</button></form>` : ''}` : '<span class="badge slate">View only</span>'}</td></tr>`).join('');
    return `<div class="grid gap-6">${panel('Find and compare medicine offers', `<form class="flex flex-col gap-3 sm:flex-row" data-demo-form="retailer-search">
      <label class="field-label flex-1">Medicine or distributor<input class="form-control" name="query" value="${esc(state.searchTerm || 'Paracetamol')}" placeholder="Search sample offers" /></label>
      <button class="btn btn-primary sm:mt-6" type="submit">Compare suppliers</button>
    </form><p class="mt-3 text-xs text-slate-500">${matches.length} fictional offer${matches.length === 1 ? '' : 's'} · Prices and availability are illustrative.</p>`)}
      ${panel('Sample supplier offers', rowsTable(['Medicine', 'Distributor', 'Pack', 'Distance', 'Stock', 'Sample rate', canEnquire ? 'Action' : 'Access'], rows || '<tr><td colspan="7" class="text-center">No sample offers match. Try another term.</td></tr>'))}</div>`;
  }

  function retailerEnquiries() {
    const rows = state.retailerEnquiries.map((enquiry) => `<article class="card p-5">
      <div class="flex flex-wrap items-start justify-between gap-3"><div><p class="font-semibold text-slate-900">${esc(enquiry.medicine)}</p><p class="text-sm text-slate-600">To ${esc(enquiry.supplier)} · Quantity ${enquiry.quantity}</p></div>
      <span class="badge ${enquiry.status === 'Quoted' ? 'green' : 'blue'}">${esc(enquiry.status)}</span></div>
      ${enquiry.response ? `<p class="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-slate-700">${esc(enquiry.response)}</p>` : ''}
    </article>`).join('');
    return panel('My enquiries', `<div class="grid gap-4">${rows || '<p class="text-sm text-slate-600">No sample enquiries yet. Start by searching and comparing supplier offers.</p>'}</div><button class="btn btn-secondary btn-sm mt-5" type="button" data-demo-view="search">Find more offers</button>`);
  }

  function renderView() {
    const views = Object.fromEntries(demo.views.map(([id]) => [id, true]));
    if (!views[state.selectedView]) state.selectedView = 'overview';
    const selectedLabel = demo.views.find(([id]) => id === state.selectedView)[1];
    const pageTitle = state.selectedView === 'overview' ? demo.title : selectedLabel;
    document.title = `${pageTitle} — ${demo.title} · Local Preview — Connect Pharma`;
    document.getElementById('demo-title').textContent = pageTitle;
    const templates = {
      overview: overviewHtml,
      accounts: adminAccounts,
      approvals: adminApprovals,
      kyc: () => role === 'admin' ? adminKyc() : accountView(role === 'supplier' ? 'Distributor' : 'Retailer'),
      revenue: adminRevenue,
      plans: () => (role === 'admin' ? adminPlans() : plansView()),
      audit: adminAudit,
      catalogue: catalogueView,
      enquiries: () => role === 'supplier' ? supplierEnquiries() : retailerEnquiries(),
      search: retailerSearch,
      coverage: () => panel('Supplier coverage', `<p class="mb-4 text-sm text-slate-600">Illustrative distributor coverage near Tamil Nadu cities. No live location data is used.</p><div class="grid gap-3 sm:grid-cols-3">${[['Chennai', '8 sample distributors'], ['Madurai', '5 sample distributors'], ['Coimbatore', '6 sample distributors']].map(([city, count]) => `<article class="card p-5"><h3 class="font-semibold">${city}</h3><p class="mt-2 text-sm text-slate-600">${count}</p></article>`).join('')}</div>`)
    };
    nav.innerHTML = demo.views.map(([id, label]) =>
      `<button class="btn btn-secondary btn-sm" type="button" data-demo-view="${id}"${state.selectedView === id ? ' aria-current="page"' : ''}>${label}</button>`
    ).join('');
    view.innerHTML = (templates[state.selectedView] || overviewHtml)();
  }

  function setView(nextView, updateUrl = true) {
    state.selectedView = nextView;
    state.selectedOffer = null;
    feedback.hidden = true;
    renderView();
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set('view', nextView);
      history.pushState({ demoView: nextView }, '', url);
    }
    document.getElementById('demo-workflow-nav').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function renderMetrics() {
    const metrics = document.getElementById('demo-metrics');
    metrics.innerHTML = demo.metrics.map(([label, value, note]) => `<article class="card p-5 cp-demo-metric">
      <p class="text-sm text-slate-600">${esc(label)}</p><p class="cp-demo-metric-value">${esc(value)}</p>
      <p class="mt-1 text-xs text-slate-500">${esc(note)}</p></article>`).join('');
  }

  function renderDemo() {
    document.title = `${demo.title} · Local Preview — Connect Pharma`;
    document.getElementById('demo-eyebrow').textContent = demo.eyebrow;
    document.getElementById('demo-title').textContent = demo.title;
    document.getElementById('demo-description').textContent = demo.description;
    document.getElementById('demo-activity-title').textContent = demo.activityTitle;
    document.getElementById('demo-capabilities-title').textContent = demo.capabilitiesTitle;
    document.getElementById('demo-activity').innerHTML = demo.activities.map((item) => `<li>${esc(item)}</li>`).join('');
    document.getElementById('demo-capabilities').innerHTML = demo.capabilities.map((item) => `<li>${esc(item)}</li>`).join('');
    renderMetrics();
    renderView();
    document.querySelectorAll('[data-demo-role]').forEach((link) => {
      if (link.dataset.demoRole === role) link.setAttribute('aria-current', 'page');
    });
    content.hidden = false;
    if (state.selectedView !== 'overview') view.scrollIntoView({ block: 'center' });
  }

  nav.addEventListener('click', (event) => {
    const button = event.target.closest('[data-demo-view]');
    if (button) setView(button.dataset.demoView);
  });
  view.addEventListener('click', (event) => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.demoView) {
      setView(target.dataset.demoView);
    } else if (target.dataset.approveAccount) {
      const account = state.accounts.find((item) => item.id === target.dataset.approveAccount);
      if (account) account.status = 'Approved';
      saveDemoState();
      showFeedback('Sample account approved in this local preview.');
      renderView();
    } else if (target.dataset.stockIndex !== undefined) {
      const item = state.catalogue[Number(target.dataset.stockIndex)];
      if (item) item.stock = item.stock === 'In stock' ? 'Out of stock' : 'In stock';
      saveDemoState();
      showFeedback('Sample catalogue stock updated.');
      renderView();
    } else if (target.dataset.enquire) {
      state.selectedOffer = state.selectedOffer === target.dataset.enquire ? null : target.dataset.enquire;
      renderView();
    } else if (target.dataset.plan) {
      state.plan = target.dataset.plan;
      saveDemoState();
      showFeedback(`${state.plan} selected for preview. No payment was started.`);
      renderView();
    }
  });
  view.addEventListener('submit', (event) => {
    const form = event.target.closest('form[data-demo-form]');
    if (!form) return;
    event.preventDefault();
    const values = new FormData(form);
    const formType = form.dataset.demoForm;
    if (formType === 'admin-approval') {
      const account = state.accounts.find((item) => item.id === form.dataset.id);
      if (account) account.status = 'Approved';
      showFeedback('Sample account approved. No real account was changed.');
    } else if (formType === 'admin-kyc') {
      const document = state.documents.find((item) => item.id === form.dataset.id);
      const decision = event.submitter instanceof HTMLButtonElement ? event.submitter.value : 'Approved';
      if (document) document.status = decision;
      showFeedback(`Sample document ${decision.toLowerCase()}. No file or account was changed.`);
    } else if (formType === 'catalogue-add') {
      state.catalogue.unshift({
        name: String(values.get('name')).trim(),
        composition: String(values.get('composition')).trim(),
        price: Number(values.get('price')),
        stock: 'In stock'
      });
      showFeedback('Sample catalogue listing added in this local preview.');
    } else if (formType === 'supplier-reply') {
      const enquiry = state.supplierEnquiries.find((item) => item.id === form.dataset.id);
      if (enquiry) {
        enquiry.status = 'Quoted';
        enquiry.response = String(values.get('response')).trim();
        const retailerEnquiry = state.retailerEnquiries.find((item) => item.id === enquiry.id);
        if (retailerEnquiry) {
          retailerEnquiry.status = 'Quoted';
          retailerEnquiry.response = enquiry.response;
        }
      }
      showFeedback('Sample quote sent. It is not sent to a real retailer.');
    } else if (formType === 'retailer-search') {
      state.searchTerm = String(values.get('query')).trim();
      showFeedback('Sample supplier comparison updated.');
    } else if (formType === 'retailer-enquiry') {
      const offer = offers.find((item) => item.id === form.dataset.id);
      if (offer) {
        const enquiryId = `sample-${Date.now()}`;
        const quantity = Number(values.get('quantity'));
        const message = String(values.get('message')).trim();
        state.retailerEnquiries.unshift({
          id: enquiryId,
          medicine: offer.medicine,
          supplier: offer.name,
          quantity,
          status: 'New',
          response: '',
          message
        });
        state.supplierEnquiries.unshift({
          id: enquiryId,
          shop: 'Meenakshi Medicals',
          medicine: offer.medicine,
          quantity,
          status: 'New',
          response: ''
        });
      }
      state.selectedOffer = null;
      saveDemoState();
      setView('enquiries');
      showFeedback('Sample enquiry sent. No real supplier was contacted.');
      return;
    }
    saveDemoState();
    renderView();
  });
  window.addEventListener('popstate', () => {
    state.selectedView = new URLSearchParams(location.search).get('view') || 'overview';
    renderView();
  });

  restoreDemoState();
  renderDemo();
})();
