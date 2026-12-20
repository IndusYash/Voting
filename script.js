// Google Sheets Web App URL (preserved for family voting)
const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbyPIQ4p0iODnRK0fTUNBBPsn9zRzTOQvgmTtaCNYVrbkMix_YqRetNfMvUN07r7smko/exec';
const STORAGE_KEY = 'car_poll_votes_v1';

// Fixed vehicle & loan constants
const LOAN = {
  downPayment: 500000,
  cngPrice: 1450000,
  evPrice: 1550000,
  cngPrincipal: 950000,
  evPrincipal: 1050000,
  annualRate: 10, // % p.a.
  months: 72, // 6 years
};

const PETROL_PRICE_LUCKNOW = 102.23; // INR / litre (CarDekho, 2026)
const PETROL_MILEAGE_EST = 15; // km / litre (real-world city est.)

const DEFAULTS = {
  dailyKm: 20,
  cngPricePerKg: 107,
  elecTariff: 7.0,
  cngMileage: 22,
  petrolShare: 5, // %
  cngMaintAnnual: 7500,
  evEff: 6.8,
  evLoss: 10, // %
  evMaintAnnual: 3000,
};

const state = { ...DEFAULTS };

const CARS = {
  'victoris-vxi': {
    name: 'Victoris VXi',
    price: '₹14.2 Lakhs (with alloy wheels)',
  },
  'grand-vitara-cng': {
    name: 'Delta CNG Grand Vitara',
    price: '₹14.5 Lakhs (with alloy wheels)',
  },
  'e-vitara': {
    name: 'e Vitara',
    price: '₹15.5 Lakhs',
  },
};

// --- Formatting helpers ---
const fmtINR = (val) =>
  '₹' + Math.round(val).toLocaleString('en-IN');

const fmtLakhs = (val) =>
  '₹' + (val / 100000).toFixed(2) + ' L';

function calcEMI(principal, annualRate, months) {
  const r = annualRate / 12 / 100;
  return (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}

const cngEMI = calcEMI(LOAN.cngPrincipal, LOAN.annualRate, LOAN.months);
const evEMI = calcEMI(LOAN.evPrincipal, LOAN.annualRate, LOAN.months);
const cngTotalLoan = cngEMI * LOAN.months;
const evTotalLoan = evEMI * LOAN.months;
const cngInterest = cngTotalLoan - LOAN.cngPrincipal;
const evInterest = evTotalLoan - LOAN.evPrincipal;

function computeMetrics(cfg, dailyKmOverride = null) {
  const dailyKm = dailyKmOverride !== null ? dailyKmOverride : cfg.dailyKm;
  const monthlyKm = dailyKm * 30;
  const petrolFrac = cfg.petrolShare / 100;

  const cngPerKm =
    (1 - petrolFrac) * (cfg.cngPricePerKg / cfg.cngMileage) +
    petrolFrac * (PETROL_PRICE_LUCKNOW / PETROL_MILEAGE_EST);

  const evPerKm = (1 / cfg.evEff) * (1 + cfg.evLoss / 100) * cfg.elecTariff;

  const cngMaintMo = cfg.cngMaintAnnual / 12;
  const evMaintMo = cfg.evMaintAnnual / 12;

  const cngFuelMo = monthlyKm * cngPerKm;
  const evFuelMo = monthlyKm * evPerKm;

  const cngEffMo = cngEMI + cngFuelMo + cngMaintMo;
  const evEffMo = evEMI + evFuelMo + evMaintMo;

  const cng6Yr = LOAN.downPayment + cngEffMo * LOAN.months;
  const ev6Yr = LOAN.downPayment + evEffMo * LOAN.months;

  // Net monthly operational savings (EV vs CNG)
  const monthlyOpSavings = (cngFuelMo + cngMaintMo) - (evFuelMo + evMaintMo);
  const emiDiff = evEMI - cngEMI;
  const monthlyNetSavings = monthlyOpSavings - emiDiff; // > 0 means EV is cheaper per month

  // Exact cumulative break-even month (starting from upfront loan obligation)
  const extraLoanTotal = evTotalLoan - cngTotalLoan;
  let breakEvenMonths = null;
  if (monthlyOpSavings > 0) {
    breakEvenMonths = extraLoanTotal / monthlyOpSavings;
  }

  return {
    dailyKm,
    monthlyKm,
    cngPerKm,
    evPerKm,
    cngMaintMo,
    evMaintMo,
    cngFuelMo,
    evFuelMo,
    cngEffMo,
    evEffMo,
    cng6Yr,
    ev6Yr,
    diff6Yr: cng6Yr - ev6Yr, // positive => EV saves money over 6 years
    monthlyOpSavings,
    monthlyNetSavings,
    breakEvenMonths,
  };
}

// --- Static Loan Section Setup + Counter Animation ---
function animateNumber(el, target, prefix = '₹', suffix = '') {
  const duration = 650;
  const start = performance.now();
  const from = 0;

  function tick(now) {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    const val = from + (target - from) * eased;
    el.innerHTML = `${prefix}${Math.round(val).toLocaleString('en-IN')}${suffix}`;
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function initLoanSection() {
  const emiDiff = evEMI - cngEMI;
  document.getElementById('heroEmiDiff').textContent = `+${fmtINR(emiDiff)}/mo`;
  document.getElementById('emiDiffVal').textContent = `${fmtINR(emiDiff)}/mo`;
  document.getElementById('interestDiffVal').textContent = fmtINR(evInterest - cngInterest);
  document.getElementById('totalLoanDiffVal').textContent = fmtINR(evTotalLoan - cngTotalLoan);

  animateNumber(document.getElementById('cngEmiCounter'), cngEMI, '₹', '<small>/mo</small>');
  animateNumber(document.getElementById('evEmiCounter'), evEMI, '₹', '<small>/mo</small>');

  const cngPrinPct = Math.round((LOAN.cngPrincipal / cngTotalLoan) * 100);
  const cngIntPct = 100 - cngPrinPct;
  document.getElementById('cngPrincipalBar').style.width = `${cngPrinPct}%`;
  document.getElementById('cngInterestBar').style.width = `${cngIntPct}%`;
  document.getElementById('cngPrincipalPct').textContent = `${cngPrinPct}%`;
  document.getElementById('cngInterestPct').textContent = `${cngIntPct}%`;

  const evPrinPct = Math.round((LOAN.evPrincipal / evTotalLoan) * 100);
  const evIntPct = 100 - evPrinPct;
  document.getElementById('evPrincipalBar').style.width = `${evPrinPct}%`;
  document.getElementById('evInterestBar').style.width = `${evIntPct}%`;
  document.getElementById('evPrincipalPct').textContent = `${evPrinPct}%`;
  document.getElementById('evInterestPct').textContent = `${evIntPct}%`;

  document.getElementById('cngInterestTotal').textContent = fmtINR(cngInterest);
  document.getElementById('cngLoanTotal').textContent = fmtINR(cngTotalLoan);
  document.getElementById('cngTotalWithDp').textContent = fmtINR(LOAN.downPayment + cngTotalLoan);

  document.getElementById('evInterestTotal').textContent = fmtINR(evInterest);
  document.getElementById('evLoanTotal').textContent = fmtINR(evTotalLoan);
  document.getElementById('evTotalWithDp').textContent = fmtINR(LOAN.downPayment + evTotalLoan);
}

// --- Render All Dynamic Sections ---
function renderDashboard() {
  const m = computeMetrics(state);

  // Slider value labels
  document.getElementById('dailyKmVal').textContent = `${state.dailyKm} km/day`;
  document.getElementById('cngPriceVal').textContent = `₹${state.cngPricePerKg} /kg`;
  document.getElementById('elecRateVal').textContent = `₹${state.elecTariff.toFixed(1)} /kWh`;
  document.getElementById('cngMileageVal').textContent = `${state.cngMileage} km/kg`;
  document.getElementById('petrolShareVal').textContent = `${state.petrolShare}%`;
  document.getElementById('cngMaintVal').textContent = `${fmtINR(state.cngMaintAnnual)} /yr`;
  document.getElementById('evEffVal').textContent = `${state.evEff.toFixed(1)} km/kWh`;
  document.getElementById('evLossVal').textContent = `${state.evLoss}%`;
  document.getElementById('evMaintVal').textContent = `${fmtINR(state.evMaintAnnual)} /yr`;

  document.getElementById('cngMaintBadge').textContent = `~${fmtINR(state.cngMaintAnnual)} / yr`;
  document.getElementById('evMaintBadge').textContent = `~${fmtINR(state.evMaintAnnual)} / yr`;
  document.getElementById('sensCngRef').textContent = `₹${state.cngPricePerKg}/kg`;

  // Estimate CNG refuelling queue hours / year (~1 refill per 160 km, 20 min each)
  const yearlyRefills = Math.max(4, Math.round((state.dailyKm * 365) / 160));
  const queueHours = Math.round((yearlyRefills * 20) / 60);
  document.getElementById('cngQueueHours').textContent = `~${queueHours} hours / year (${yearlyRefills} stops)`;

  // Hero pills & KPIs
  document.getElementById('heroKmLabel').textContent = state.dailyKm;
  document.querySelectorAll('[data-preset-km]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.presetKm) === state.dailyKm);
  });

  const evWins6Yr = m.diff6Yr > 0;
  const heroWinner = document.getElementById('heroWinner');
  const heroWinnerNote = document.getElementById('heroWinnerNote');
  if (Math.abs(m.diff6Yr) < 5000) {
    heroWinner.textContent = 'Virtually Tied';
    heroWinner.className = 'stat-value';
    heroWinnerNote.textContent = 'Within ₹5,000 over 6 years';
  } else if (evWins6Yr) {
    heroWinner.textContent = 'e Vitara Wins';
    heroWinner.className = 'stat-value text-ev';
    heroWinnerNote.textContent = `Saves ${fmtINR(m.diff6Yr)} over 6 yrs`;
  } else {
    heroWinner.textContent = 'CNG Wins';
    heroWinner.className = 'stat-value text-cng';
    heroWinnerNote.textContent = `Saves ${fmtINR(Math.abs(m.diff6Yr))} over 6 yrs`;
  }

  // Per-km banner
  document.getElementById('cngPerKmBig').innerHTML = `₹${m.cngPerKm.toFixed(2)}<small>/km</small>`;
  document.getElementById('evPerKmBig').innerHTML = `₹${m.evPerKm.toFixed(2)}<small>/km</small>`;
  document.getElementById('cngPerKmDetail').textContent =
    state.petrolShare > 0 ? `incl. ${state.petrolShare}% petrol blend` : '100% CNG assumption';
  document.getElementById('evPerKmDetail').textContent =
    state.evLoss > 0 ? `incl. ${state.evLoss}% charging loss` : 'no charging loss';

  const pkDiff = m.cngPerKm - m.evPerKm;
  document.getElementById('perKmSavingsBadge').textContent =
    pkDiff >= 0
      ? `e Vitara saves ₹${pkDiff.toFixed(2)}/km`
      : `CNG saves ₹${Math.abs(pkDiff).toFixed(2)}/km`;

  const maxPk = Math.max(m.cngPerKm, m.evPerKm, 0.01);
  document.getElementById('pkBarCng').style.width = `${Math.round((m.cngPerKm / maxPk) * 100)}%`;
  document.getElementById('pkBarEv').style.width = `${Math.round((m.evPerKm / maxPk) * 100)}%`;

  // Running cost horizon table
  const horizons = [
    { label: 'Daily', days: 1 },
    { label: 'Monthly', days: 30 },
    { label: 'Annual', days: 365 },
    { label: '6 Years (72 mo)', days: 365 * 6 },
  ];
  const rBody = document.getElementById('runningHorizonBody');
  rBody.innerHTML = '';
  for (const h of horizons) {
    const dist = state.dailyKm * h.days;
    const cngCost = dist * m.cngPerKm;
    const evCost = dist * m.evPerKm;
    const save = cngCost - evCost;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${h.label}</strong></td>
      <td>${Math.round(dist).toLocaleString('en-IN')} km</td>
      <td class="col-cng">${fmtINR(cngCost)}</td>
      <td class="col-ev">${fmtINR(evCost)}</td>
      <td class="${save >= 0 ? 'save-ev' : 'save-cng'}">${save >= 0 ? fmtINR(save) : '−' + fmtINR(Math.abs(save))}</td>
    `;
    rBody.appendChild(tr);
  }

  // Daily Usage Scenarios Cards
  renderScenarios();

  // 6-Year KPI Row
  document.getElementById('sixYrCngTotal').textContent = fmtLakhs(m.cng6Yr);
  document.getElementById('sixYrEvTotal').textContent = fmtLakhs(m.ev6Yr);
  document.getElementById('sixYrNetDiff').textContent = evWins6Yr
    ? `e Vitara saves ${fmtINR(m.diff6Yr)}`
    : `CNG saves ${fmtINR(Math.abs(m.diff6Yr))}`;
  document.getElementById('sixYrNetDiff').className = evWins6Yr ? 'text-ev' : 'text-cng';

  const beEl = document.getElementById('breakEvenLabel');
  if (m.breakEvenMonths === null || m.breakEvenMonths <= 0) {
    beEl.textContent = 'Never';
  } else if (m.breakEvenMonths > 72) {
    beEl.textContent = `${(m.breakEvenMonths / 12).toFixed(1)} yrs (past loan)`;
  } else {
    beEl.textContent = `Month ${Math.ceil(m.breakEvenMonths)} (~${(m.breakEvenMonths / 12).toFixed(1)} yrs)`;
  }

  renderCumulativeChart(m);
  renderYearwiseTable(m);
  renderSensitivityTable();
  renderVerdict(m);
}

function renderScenarios() {
  const presets = [
    { km: 5, label: 'Low Usage', desc: 'Short errands & city hops' },
    { km: 20, label: 'Moderate Usage', desc: 'Typical family daily routine' },
    { km: 40, label: 'High Usage', desc: 'Office commute + family runs' },
  ];

  const grid = document.getElementById('scenariosGrid');
  grid.innerHTML = '';

  const allMetrics = presets.map((p) => ({ ...p, m: computeMetrics(state, p.km) }));
  const maxEff = Math.max(...allMetrics.map((x) => Math.max(x.m.cngEffMo, x.m.evEffMo)));

  for (const item of allMetrics) {
    const { km, label, m } = item;
    const isActive = state.dailyKm === km;
    const evCheaper = m.evEffMo < m.cngEffMo;
    const diff = Math.abs(m.cngEffMo - m.evEffMo);

    const card = document.createElement('div');
    card.className = `scenario-card${isActive ? ' active-scenario' : ''}`;
    card.innerHTML = `
      <div class="sc-head">
        <span class="sc-title">${label}</span>
        <span class="sc-km">${km} km / day</span>
      </div>
      <p class="sc-dist">${m.monthlyKm.toLocaleString('en-IN')} km / month · ${item.desc}</p>
      <div class="sc-compare-bars">
        <div class="sc-bar-row">
          <div class="sc-bar-label">
            <span>Grand Vitara CNG</span>
            <strong>${fmtINR(m.cngEffMo)}/mo</strong>
          </div>
          <div class="sc-track"><div class="sc-fill-cng" style="width:${(m.cngEffMo / maxEff) * 100}%"></div></div>
        </div>
        <div class="sc-bar-row">
          <div class="sc-bar-label">
            <span>e Vitara</span>
            <strong>${fmtINR(m.evEffMo)}/mo</strong>
          </div>
          <div class="sc-track"><div class="sc-fill-ev" style="width:${(m.evEffMo / maxEff) * 100}%"></div></div>
        </div>
      </div>
      <div class="sc-breakdown">
        <span>CNG fuel: ${fmtINR(m.cngFuelMo)}/mo</span>
        <span>EV power: ${fmtINR(m.evFuelMo)}/mo</span>
        <span>CNG service: ${fmtINR(m.cngMaintMo)}/mo</span>
        <span>EV service: ${fmtINR(m.evMaintMo)}/mo</span>
      </div>
      <div class="sc-verdict-chip ${evCheaper ? 'chip-ev' : 'chip-cng'}">
        ${evCheaper ? `e Vitara cheaper by ${fmtINR(diff)}/mo` : `CNG cheaper by ${fmtINR(diff)}/mo`}
      </div>
    `;

    card.addEventListener('click', () => {
      state.dailyKm = km;
      document.getElementById('dailyKmSlider').value = km;
      renderDashboard();
    });

    grid.appendChild(card);
  }
}

function renderCumulativeChart(m) {
  const svg = document.getElementById('cumulativeChart');
  const W = 880, H = 340;
  const pad = { top: 24, right: 36, bottom: 44, left: 74 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  // Compute cumulative cost series from month 0 to 72 (includes remaining loan obligation only as paid, or full cash outflow)
  // Using actual cash outflow: Down payment + m*(EMI + Fuel + Maint)
  const cngPts = [];
  const evPts = [];
  let maxVal = 0;

  for (let mo = 0; mo <= 72; mo++) {
    const cVal = LOAN.downPayment + mo * m.cngEffMo;
    const eVal = LOAN.downPayment + mo * m.evEffMo;
    cngPts.push({ mo, val: cVal });
    evPts.push({ mo, val: eVal });
    maxVal = Math.max(maxVal, cVal, eVal);
  }

  const yMin = LOAN.downPayment * 0.9;
  const yMax = maxVal * 1.06;

  const xScale = (mo) => pad.left + (mo / 72) * innerW;
  const yScale = (val) => pad.top + innerH - ((val - yMin) / (yMax - yMin)) * innerH;

  const toPath = (pts) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.mo).toFixed(1)} ${yScale(p.val).toFixed(1)}`).join(' ');

  // Grid lines
  let gridSvg = '';
  const ySteps = 5;
  for (let i = 0; i <= ySteps; i++) {
    const val = yMin + ((yMax - yMin) * i) / ySteps;
    const y = yScale(val);
    gridSvg += `
      <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 4"/>
      <text x="${pad.left - 12}" y="${y + 4}" text-anchor="end" fill="#9aa4b2" font-size="11">₹${(val / 100000).toFixed(1)}L</text>
    `;
  }

  for (let yr = 0; yr <= 6; yr++) {
    const x = xScale(yr * 12);
    gridSvg += `
      <line x1="${x}" y1="${pad.top}" x2="${x}" y2="${H - pad.bottom}" stroke="rgba(255,255,255,0.04)"/>
      <text x="${x}" y="${H - pad.bottom + 22}" text-anchor="middle" fill="#9aa4b2" font-size="11">Yr ${yr}</text>
    `;
  }

  // Note: full break-even includes the extra ₹1L loan difference (not just monthly EMI cashflow)
  let beMarker = '';
  if (m.breakEvenMonths !== null && m.breakEvenMonths > 0 && m.breakEvenMonths <= 72) {
    const beMo = m.breakEvenMonths;
    const bx = xScale(beMo);
    const by = yScale(LOAN.downPayment + beMo * m.cngEffMo);
    beMarker = `
      <line x1="${bx}" y1="${pad.top}" x2="${bx}" y2="${H - pad.bottom}" stroke="#10b981" stroke-dasharray="4 4" stroke-width="1.2"/>
      <circle cx="${bx}" cy="${by}" r="6" fill="#10b981" stroke="#101318" stroke-width="2"/>
      <text x="${bx}" y="${pad.top + 14}" text-anchor="middle" fill="#6ee7b7" font-size="11" font-weight="700">Break-even ~Mo ${Math.ceil(beMo)}</text>
    `;
  }

  const endCngY = yScale(cngPts[72].val);
  const endEvY = yScale(evPts[72].val);

  svg.innerHTML = `
    ${gridSvg}
    ${beMarker}
    <path d="${toPath(cngPts)}" fill="none" stroke="#f97316" stroke-width="3" stroke-linecap="round"/>
    <path d="${toPath(evPts)}" fill="none" stroke="#0ea5e9" stroke-width="3" stroke-linecap="round"/>
    <circle cx="${xScale(72)}" cy="${endCngY}" r="5" fill="#f97316"/>
    <circle cx="${xScale(72)}" cy="${endEvY}" r="5" fill="#0ea5e9"/>
    <text x="${xScale(72) - 8}" y="${endCngY - 10}" text-anchor="end" fill="#fdba74" font-size="11" font-weight="700">CNG ${fmtLakhs(cngPts[72].val)}</text>
    <text x="${xScale(72) - 8}" y="${endEvY + 18}" text-anchor="end" fill="#7dd3fc" font-size="11" font-weight="700">EV ${fmtLakhs(evPts[72].val)}</text>
  `;
}

function renderYearwiseTable(m) {
  const tbody = document.getElementById('yearwiseBody');
  tbody.innerHTML = '';

  for (let yr = 1; yr <= 6; yr++) {
    const mo = yr * 12;
    const cVal = LOAN.downPayment + mo * m.cngEffMo;
    const eVal = LOAN.downPayment + mo * m.evEffMo;
    // Compare total obligation at year end (incl remaining extra principal/interest accounted smoothly over 72 mo via EMI)
    const diff = cVal - eVal;
    const evAhead = diff > 0;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>Year ${yr}</strong> (${mo} mo)</td>
      <td class="col-cng">${fmtINR(cVal)}</td>
      <td class="col-ev">${fmtINR(eVal)}</td>
      <td class="${evAhead ? 'save-ev' : 'save-cng'}">${evAhead ? '+' + fmtINR(diff) : '−' + fmtINR(Math.abs(diff))}</td>
      <td>${evAhead ? 'e Vitara' : 'CNG'}</td>
    `;
    tbody.appendChild(tr);
  }
}

function renderSensitivityTable() {
  const kms = [5, 10, 20, 30, 40, 50];
  const tariffs = [5.5, 7.0, 8.5, 10.0];
  const table = document.getElementById('sensitivityTable');

  let html = '<thead><tr><th>Daily km ↓ / Tariff →</th>';
  for (const t of tariffs) {
    html += `<th>₹${t.toFixed(1)}/kWh</th>`;
  }
  html += '</tr></thead><tbody>';

  for (const km of kms) {
    html += `<tr><td>${km} km/day</td>`;
    for (const t of tariffs) {
      const m = computeMetrics({ ...state, elecTariff: t }, km);
      const evWins = m.diff6Yr > 0;
      const absL = (Math.abs(m.diff6Yr) / 100000).toFixed(2);
      html += `<td class="${evWins ? 'sens-ev' : 'sens-cng'}">${evWins ? 'EV' : 'CNG'} ₹${absL}L</td>`;
    }
    html += '</tr>';
  }

  html += '</tbody>';
  table.innerHTML = html;
}

function renderVerdict(m) {
  document.getElementById('verdictKm').textContent = state.dailyKm;
  const card = document.getElementById('verdictCard');
  const h = document.getElementById('verdictHeadline');
  const body = document.getElementById('verdictBody');
  const pills = document.getElementById('verdictPills');

  const evWins = m.diff6Yr > 0;
  card.classList.toggle('verdict-cng', !evWins);

  if (evWins) {
    h.textContent = `At ${state.dailyKm} km/day, the e Vitara pays for its extra ₹1 lakh — and saves ${fmtINR(m.diff6Yr)} more.`;
    body.textContent =
      `Even with the higher loan EMI (+${fmtINR(evEMI - cngEMI)}/mo), the e Vitara cuts monthly fuel and service expenses enough to recover the full extra ₹1,33,386 loan cost ` +
      (m.breakEvenMonths && m.breakEvenMonths <= 72
        ? `in roughly ${Math.ceil(m.breakEvenMonths)} months (~${(m.breakEvenMonths / 12).toFixed(1)} years). `
        : `within the ownership window. `) +
      `On top of the financial upside, home charging eliminates CNG station queues.`;
  } else {
    h.textContent = `At ${state.dailyKm} km/day, Grand Vitara CNG is cheaper by ${fmtINR(Math.abs(m.diff6Yr))} over 6 years.`;
    body.textContent =
      `With lower daily driving, fuel and maintenance savings do not fully offset the e Vitara's extra ₹${fmtINR(evEMI - cngEMI)}/mo EMI within 6 years. ` +
      `Choosing the e Vitara at this usage level is a convenience and future-proofing choice (home charging, smoother EV drive, zero queues) rather than a pure cost saving.`;
  }

  pills.innerHTML = `
    <span class="v-pill">CNG: ${fmtINR(m.cngEffMo)}/mo total</span>
    <span class="v-pill">e Vitara: ${fmtINR(m.evEffMo)}/mo total</span>
    <span class="v-pill">Running: ₹${m.cngPerKm.toFixed(2)} vs ₹${m.evPerKm.toFixed(2)} /km</span>
  `;
}

// --- Bind Sliders & Scenario Presets ---
const sliderBindings = [
  ['dailyKmSlider', 'dailyKm'],
  ['cngPriceSlider', 'cngPricePerKg'],
  ['elecRateSlider', 'elecTariff'],
  ['cngMileageSlider', 'cngMileage'],
  ['petrolShareSlider', 'petrolShare'],
  ['cngMaintSlider', 'cngMaintAnnual'],
  ['evEffSlider', 'evEff'],
  ['evLossSlider', 'evLoss'],
  ['evMaintSlider', 'evMaintAnnual'],
];

for (const [elId, key] of sliderBindings) {
  const el = document.getElementById(elId);
  el.addEventListener('input', () => {
    state[key] = Number(el.value);
    renderDashboard();
  });
}

document.querySelectorAll('[data-preset-km]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.dailyKm = Number(btn.dataset.presetKm);
    document.getElementById('dailyKmSlider').value = state.dailyKm;
    renderDashboard();
  });
});

document.getElementById('resetAssumptionsBtn').addEventListener('click', () => {
  Object.assign(state, DEFAULTS);
  for (const [elId, key] of sliderBindings) {
    document.getElementById(elId).value = state[key];
  }
  renderDashboard();
});

// ======================================================
// FAMILY VOTING (Connected to Google Sheets Apps Script)
// ======================================================
const voterNameInput = document.getElementById('voterName');
const nameError = document.getElementById('nameError');
const toastEl = document.getElementById('toast');
const totalVotesLabel = document.getElementById('totalVotesLabel');
const heroVoteCount = document.getElementById('heroVoteCount');
const leaderPill = document.getElementById('leaderPill');
const leaderNameEl = document.getElementById('leaderName');
const votesList = document.getElementById('votesList');
const refreshVotesBtn = document.getElementById('refreshVotesBtn');
const copyResultsBtn = document.getElementById('copyResultsBtn');
const resetVotesBtn = document.getElementById('resetVotesBtn');
const storageStatusEl = document.getElementById('storageStatus');
const voteButtons = document.querySelectorAll('[data-vote]');
const carCards = document.querySelectorAll('.car-card');

const isSheetEnabled = Boolean(GOOGLE_SHEET_URL.trim());
let currentVotes = [];
let isBusy = false;
let toastTimer = null;

function setBusy(busy) {
  isBusy = busy;
  voteButtons.forEach((btn) => { btn.disabled = busy; });
  refreshVotesBtn.disabled = busy;
  resetVotesBtn.disabled = busy;
}

function updateStorageBanner() {
  if (isSheetEnabled) {
    storageStatusEl.textContent = 'Votes sync live with Google Sheets across all family devices.';
    refreshVotesBtn.hidden = false;
  } else {
    storageStatusEl.textContent = 'Local preview mode (localStorage).';
    refreshVotesBtn.hidden = true;
  }
}

function loadLocalVotes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalVotes(votes) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(votes));
}

async function fetchVotes() {
  if (!isSheetEnabled) {
    currentVotes = loadLocalVotes();
    renderVotes();
    return;
  }

  setBusy(true);
  try {
    const res = await fetch(GOOGLE_SHEET_URL, { method: 'GET' });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Failed to load votes.');
    currentVotes = Array.isArray(data.votes) ? data.votes : [];
    renderVotes();
  } catch (err) {
    showToast(`Could not load votes: ${err.message}`, true);
  } finally {
    setBusy(false);
  }
}

function showToast(message, isWarning = false) {
  toastEl.textContent = message;
  toastEl.classList.toggle('warning', isWarning);
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 3400);
}

function clearNameError() {
  nameError.textContent = '';
  voterNameInput.classList.remove('input-error');
}

function formatTime(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderVotes() {
  const votes = currentVotes;
  const total = votes.length;

  const counts = {
    'victoris-vxi': 0,
    'grand-vitara-cng': 0,
    'e-vitara': 0,
  };

  for (const vote of votes) {
    if (counts[vote.carId] !== undefined) counts[vote.carId] += 1;
  }

  const maxVotes = Math.max(...Object.values(counts));
  const leaders =
    maxVotes > 0 ? Object.keys(counts).filter((id) => counts[id] === maxVotes) : [];

  carCards.forEach((card) => {
    const id = card.dataset.carId;
    const count = counts[id];
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    card.querySelector(`[data-count="${id}"]`).textContent = count === 1 ? '1 vote' : `${count} votes`;
    card.querySelector(`[data-pct="${id}"]`).textContent = `${pct}%`;
    card.querySelector(`[data-bar="${id}"]`).style.width = `${pct}%`;

    const isLeading = maxVotes > 0 && leaders.length === 1 && leaders[0] === id;
    card.classList.toggle('leading', isLeading);
    const flag = card.querySelector('.leading-flag');
    if (flag) flag.hidden = !isLeading;
  });

  heroVoteCount.textContent = String(total);
  totalVotesLabel.textContent = total === 1 ? '1 total vote so far' : `${total} total votes so far`;

  if (total === 0) {
    leaderPill.hidden = true;
  } else if (leaders.length === 1) {
    leaderPill.hidden = false;
    leaderNameEl.textContent = CARS[leaders[0]].name;
  } else {
    leaderPill.hidden = false;
    leaderNameEl.textContent = 'Tie!';
  }

  votesList.innerHTML = '';
  if (total === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = 'No votes yet. Be the first in the family to vote!';
    votesList.appendChild(empty);
    return;
  }

  for (const vote of [...votes].reverse()) {
    const li = document.createElement('li');
    li.className = 'vote-item';

    const meta = document.createElement('div');
    meta.className = 'voter-meta';

    const nameStrong = document.createElement('strong');
    nameStrong.textContent = vote.name;

    const timeSpan = document.createElement('span');
    timeSpan.className = 'vote-time';
    timeSpan.textContent = formatTime(vote.timestamp);

    meta.appendChild(nameStrong);
    meta.appendChild(timeSpan);

    const choice = document.createElement('span');
    choice.className = 'vote-choice';
    choice.textContent = CARS[vote.carId]?.name || vote.carName || vote.carId;

    li.appendChild(meta);
    li.appendChild(choice);
    votesList.appendChild(li);
  }
}

async function castVote(carId) {
  if (isBusy) return;
  const name = voterNameInput.value.trim();
  if (!name) {
    nameError.textContent = 'Please enter your name before voting.';
    voterNameInput.classList.add('input-error');
    voterNameInput.focus();
    return;
  }

  clearNameError();

  if (isSheetEnabled) {
    setBusy(true);
    try {
      const res = await fetch(GOOGLE_SHEET_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ name, carId }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Could not save vote.');

      showToast(
        data.updated
          ? `Updated ${name}'s vote from ${data.previousCar} to ${CARS[carId].name}.`
          : `Thanks, ${name}! Your vote for ${CARS[carId].name} is saved.`,
        Boolean(data.updated)
      );
      voterNameInput.value = '';
      await fetchVotes();
    } catch (err) {
      showToast(`Failed to save vote: ${err.message}`, true);
    } finally {
      setBusy(false);
    }
    return;
  }

  const votes = loadLocalVotes();
  const idx = votes.findIndex((v) => v.name.toLowerCase() === name.toLowerCase());
  const entry = { name, carId, timestamp: new Date().toISOString() };
  if (idx !== -1) {
    const prev = CARS[votes[idx].carId]?.name;
    votes[idx] = entry;
    showToast(`Updated ${name}'s vote from ${prev} to ${CARS[carId].name}.`, true);
  } else {
    votes.push(entry);
    showToast(`Thanks, ${name}! Your vote for ${CARS[carId].name} is saved.`);
  }
  saveLocalVotes(votes);
  currentVotes = votes;
  voterNameInput.value = '';
  renderVotes();
}

voterNameInput.addEventListener('input', () => {
  if (voterNameInput.value.trim()) clearNameError();
});

voteButtons.forEach((btn) => {
  btn.addEventListener('click', () => castVote(btn.dataset.vote));
});

refreshVotesBtn.addEventListener('click', fetchVotes);

copyResultsBtn.addEventListener('click', async () => {
  if (currentVotes.length === 0) {
    showToast('No votes to copy yet.', true);
    return;
  }
  const counts = { 'victoris-vxi': 0, 'grand-vitara-cng': 0, 'e-vitara': 0 };
  currentVotes.forEach((v) => {
    if (counts[v.carId] !== undefined) counts[v.carId] += 1;
  });

  const lines = [
    'Family Car Poll Results:',
    `- Victoris VXi (₹14.2L): ${counts['victoris-vxi']} vote(s)`,
    `- Delta CNG Grand Vitara (₹14.5L): ${counts['grand-vitara-cng']} vote(s)`,
    `- e Vitara (₹15.5L): ${counts['e-vitara']} vote(s)`,
    '',
    'Votes:',
    ...currentVotes.map((v) => `- ${v.name}: ${CARS[v.carId]?.name || v.carName || v.carId}`),
  ];

  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    showToast('Results copied to clipboard!');
  } catch {
    showToast('Could not copy automatically.', true);
  }
});

resetVotesBtn.addEventListener('click', async () => {
  if (currentVotes.length === 0) {
    showToast('No votes to reset.', true);
    return;
  }
  if (!confirm('Clear all saved votes? This cannot be undone.')) return;

  if (isSheetEnabled) {
    setBusy(true);
    try {
      const res = await fetch(GOOGLE_SHEET_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'reset' }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Could not reset votes.');
      currentVotes = [];
      renderVotes();
      showToast('All votes cleared from Google Sheets.');
    } catch (err) {
      showToast(`Failed to reset: ${err.message}`, true);
    } finally {
      setBusy(false);
    }
    return;
  }

  saveLocalVotes([]);
  currentVotes = [];
  renderVotes();
  showToast('All votes have been cleared.');
});

// Initialize everything
initLoanSection();
renderDashboard();
updateStorageBanner();
fetchVotes();
