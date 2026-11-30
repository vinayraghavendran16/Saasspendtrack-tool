const classic = view => '/owner-classic.html#' + view;
const financial = '/financial-intelligence.html';
const renewalAnalytics = '/renewal-ai-analytics.html';
const usd = value => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

const vendors = [
  { name: 'Salesforce', team: 'GTM', spend: 58666, seats: '112 / 150', notice: '18 Jan 2027', renewal: '18 Apr 2027' },
  { name: 'Snowflake', team: 'Engineering', spend: 48000, seats: 'Usage-based', notice: '22 Feb 2027', renewal: '23 Apr 2027' },
  { name: 'Okta', team: 'IT', spend: 21600, seats: '186 / 200', notice: '13 Mar 2027', renewal: '12 May 2027' },
  { name: 'Slack', team: 'Operations', spend: 18000, seats: '176 / 200', notice: '5 Apr 2027', renewal: '5 May 2027' },
];
const total = vendors.reduce((sum, vendor) => sum + vendor.spend, 0);
const budget = 160000;
const scenarios = [
  { label: 'Renew current scope', spend: 58666 },
  { label: 'Reduce unused seats', spend: 51000 },
  { label: 'Consolidate add-ons', spend: 47500 },
];
const badge = (label, ok = false) => `<span class="badge${ok ? ' ok' : ''}">${label}</span>`;
const link = (label, href, primary = false) => `<a class="button${primary ? ' primary' : ''}" href="${href}">${label} →</a>`;

function metrics(items) {
  return `<section class="metrics" aria-label="Key metrics">${items.map(([label, value, note]) =>
    `<div class="metric"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`).join('')}</section>`;
}

function table(title, headings, rows) {
  return `<div class="table-wrap" role="region" aria-label="${title}" tabindex="0"><table>
    <caption>${title}</caption>
    <thead><tr>${headings.map(heading => `<th scope="col">${heading}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

function panel(title, body) {
  return `<section class="panel"><h2>${title}</h2>${body}</section>`;
}

function quickLinks(items) {
  return `<div class="quick-links">${items.map(([label, href]) => `<a href="${href}">${label} →</a>`).join('')}</div>`;
}

function renewalTable() {
  return table('Renewal calendar', ['Vendor', 'Give notice by', 'Renews', 'Annual spend'],
    vendors.map(vendor => [vendor.name, vendor.notice, vendor.renewal, usd(vendor.spend)]));
}

const modules = {
  overview: {
    title: 'Overview',
    description: 'See where software spend stands and which decisions need attention.',
    action: ['Open actions', '#actions'],
    render: () => metrics([
      ['Annualized spend', usd(total), '4 tracked vendors'],
      ['Budget remaining', usd(budget - total), 'Against a ' + usd(budget) + ' budget'],
      ['Upcoming notice deadlines', '2', 'In the next 90 days'],
      ['Decisions awaiting review', '1', 'Salesforce renewal'],
    ]) + `<div class="columns">${panel('Upcoming renewals', renewalTable() + link('Open renewals', '#renewals'))}
      ${panel('Spend by team', vendors.map(vendor => `<div class="bar-row"><span>${vendor.team}</span><meter min="0" max="60000" value="${vendor.spend}" aria-label="${vendor.team} spend"></meter><strong>${usd(vendor.spend)}</strong></div>`).join(''))}</div>
      ${panel('Continue working', quickLinks([['Review the Salesforce renewal options', '#decisions'], ['Check financial evidence', financial], ['Browse software and contracts', '#portfolio']]))}`,
  },
  financials: {
    title: 'Financials',
    description: 'Review spend, budget position, and financial outcomes.',
    action: ['Open Financial Intelligence', financial],
    render: () => metrics([
      ['Annualized spend', usd(total), 'Across four vendors'],
      ['Annual budget', usd(budget), 'Sample approved budget'],
      ['Budget remaining', usd(budget - total), 'Annual budget less tracked spend'],
      ['Cost per employee', '$30', 'Sample invoiced cost for one month'],
    ]) + `<div class="columns">${panel('Vendor spend', table('Vendor spend', ['Vendor', 'Team', 'Annualized'], vendors.map(v => [v.name, v.team, usd(v.spend)])))}
      ${panel('Savings & ROI', '<p class="hint">Review invoice evidence, historical cost per employee, and recorded financial outcomes in the owner preview.</p>' + link('Review financial evidence', financial))}</div>
      ${panel('Spend tools', quickLinks([['Open invoices', classic('invoices')], ['Open spend analytics', classic('analytics')]]))}`,
  },
  portfolio: {
    title: 'Technology Portfolio',
    description: 'Find software, contracts, licence usage, and vendor relationships.',
    action: ['Open subscriptions', classic('subscriptions')],
    render: () => panel('Software inventory', table('Software inventory', ['Vendor', 'Owning team', 'Annual spend', 'Seats in use'], vendors.map(v => [v.name, v.team, usd(v.spend), v.seats]))) +
      panel('Portfolio tools', quickLinks([['Review contracts and clauses', classic('contracts')], ['Open vendor register', classic('vendors')], ['Check licence usage', classic('consumption')]])) +
      panel('Technology dependencies', table('Example technology dependencies', ['Application', 'Depends on', 'Dependency'], [['Salesforce', 'Okta', 'Single sign-on'], ['Slack', 'Okta', 'Single sign-on'], ['Salesforce', 'Snowflake', 'Reporting data flow']])),
  },
  decisions: {
    title: 'Decisions',
    description: 'Compare options before renewing, purchasing, or consolidating software.',
    action: ['Open scenario planner', classic('scenario')],
    render: () => `<div class="columns">${panel('Salesforce renewal options', table('Salesforce renewal options', ['Option', 'Annual estimate', 'Estimated savings'], scenarios.map(option => [option.label, usd(option.spend), usd(scenarios[0].spend - option.spend)])))}
      ${panel('Compare a scenario', `<div class="scenario"><label for="scenario">Renewal option</label><select id="scenario">${scenarios.map((option, i) => `<option value="${i}">${option.label}</option>`).join('')}</select><output for="scenario" aria-live="polite" id="scenario-result"></output><p class="hint">Illustrative estimates. Review the contract and usage evidence before choosing.</p></div>`)}</div>
      ${panel('Decision evidence', quickLinks([['Review licence usage', classic('consumption')], ['Open renewal analytics', renewalAnalytics], ['Open contract terms', classic('contracts')]]))}`,
  },
  actions: {
    title: 'Actions',
    description: 'See the work that needs an owner, a review, or a decision.',
    action: ['Open Owner Inbox', classic('owner')],
    render: () => panel('Work queue', table('Example work queue', ['Action', 'Owner', 'Status'], [
      ['<a href="#decisions">Compare Salesforce renewal options</a>', 'GTM Operations', badge('Needs decision')],
      ['<a href="#renewals">Confirm Snowflake notice deadline</a>', 'Engineering', badge('Review due')],
      ['<a href="#financials">Reconcile Okta invoice evidence</a>', 'Finance', badge('Ready to review', true)],
    ])) + panel('Action tools', quickLinks([['Open alerts', classic('alerts')], ['Open approvals', classic('approvals')]])),
  },
  renewals: {
    title: 'Renewals',
    description: 'Track notice deadlines, prepare negotiations, and review recorded outcomes.',
    action: ['Open AI Decision Analytics', renewalAnalytics],
    render: () => panel('Renewal calendar', renewalTable()) +
      panel('Renewal tools', quickLinks([['Compare Salesforce options', '#decisions'], ['Open Renewal Center', classic('renewal-center')], ['Review contract clauses', classic('contracts')], ['View recommendation outcomes', renewalAnalytics]])),
  },
  reporting: {
    title: 'Reporting',
    description: 'Find the reports that Finance, Procurement, and IT use to review software spend.',
    action: ['Open reporting tools', classic('reporting')],
    render: () => panel('Report library', table('Example reports', ['Report', 'Audience', 'Source'], [
      ['<a href="#financials">Spend and budget summary</a>', 'Finance', 'Vendor spend'],
      ['<a href="#renewals">Upcoming renewal decisions</a>', 'Procurement', 'Notice dates and owners'],
      ['<a href="#portfolio">Licence utilization</a>', 'IT', 'Assigned and used seats'],
      ['<a href="' + financial + '">Financial evidence and outcomes</a>', 'Finance', 'Financial Intelligence'],
    ])),
  },
  administration: {
    title: 'Administration',
    description: 'Manage how your workspace is organized and who can access it.',
    action: ['Open Team & access', classic('team-access')],
    render: () => panel('Workspace settings', quickLinks([
      ['Team directory', classic('team')], ['Roles and invitations', classic('team-access')],
      ['Integrations', classic('integrations')], ['Data sources', classic('data-sources')],
      ['Workspace settings', classic('workspace')],
    ])),
  },
};

const nav = document.getElementById('modules');
const main = document.getElementById('main');
const theme = document.getElementById('theme');
const root = document.documentElement;
nav.innerHTML = Object.entries(modules).map(([id, item]) => `<a href="#${id}">${item.title}</a>`).join('');

function render(focus) {
  const id = window.location.hash.slice(1);
  const selected = Object.hasOwn(modules, id) ? id : 'overview';
  const item = modules[selected];
  for (const anchor of nav.children) {
    if (anchor.hash === '#' + selected) anchor.setAttribute('aria-current', 'page');
    else anchor.removeAttribute('aria-current');
  }
  document.title = item.title + ' | SaaS Spend Track';
  document.getElementById('breadcrumb').textContent = item.title;
  main.innerHTML = `<div class="heading"><div><h1>${item.title}</h1><p class="description">${item.description}</p></div>
    ${link(...item.action, true)}</div>${item.render()}`;
  const scenario = document.getElementById('scenario');
  if (scenario) {
    const update = () => {
      const option = scenarios[scenario.value];
      document.getElementById('scenario-result').textContent =
        usd(option.spend) + '/year · ' + usd(scenarios[0].spend - option.spend) + ' estimated savings';
    };
    scenario.addEventListener('change', update);
    update();
  }
  if (focus) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

function setTheme(value) {
  root.dataset.theme = value;
  theme.textContent = value === 'dark' ? 'Light mode' : 'Dark mode';
}

setTheme(localStorage.getItem('owner-workspace-theme') ||
  (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
theme.addEventListener('click', () => {
  const value = root.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(value);
  localStorage.setItem('owner-workspace-theme', value);
});
window.addEventListener('hashchange', () => {
  if (window.location.hash !== '#main') render(true);
});
render(false);
