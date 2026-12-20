// Paste your Google Apps Script Web App URL inside the quotes below.
// When left empty, votes are saved locally in this browser (localStorage).
const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbyPIQ4p0iODnRK0fTUNBBPsn9zRzTOQvgmTtaCNYVrbkMix_YqRetNfMvUN07r7smko/exec';

const STORAGE_KEY = 'car_poll_votes_v1';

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

const voterNameInput = document.getElementById('voterName');
const nameError = document.getElementById('nameError');
const toastEl = document.getElementById('toast');
const totalVotesLabel = document.getElementById('totalVotesLabel');
const totalVotesCount = document.getElementById('totalVotesCount');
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
  voteButtons.forEach((btn) => {
    btn.disabled = busy;
  });
  refreshVotesBtn.disabled = busy;
  resetVotesBtn.disabled = busy;
}

function updateStorageBanner() {
  if (isSheetEnabled) {
    storageStatusEl.textContent = 'Connected to Google Sheets — votes sync across all devices.';
    refreshVotesBtn.hidden = false;
  } else {
    storageStatusEl.innerHTML =
      'Local preview mode (<code>localStorage</code>). Add your <code>GOOGLE_SHEET_URL</code> in <code>script.js</code> to sync votes to Google Sheets.';
    refreshVotesBtn.hidden = true;
  }
}

// --- Local storage helpers (fallback before Google Sheet URL is added) ---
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

// --- Google Sheets helpers (Apps Script Web App) ---
async function fetchVotes() {
  if (!isSheetEnabled) {
    currentVotes = loadLocalVotes();
    render();
    return;
  }

  setBusy(true);
  try {
    const res = await fetch(GOOGLE_SHEET_URL, { method: 'GET' });
    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || 'Failed to load votes.');
    }
    currentVotes = Array.isArray(data.votes) ? data.votes : [];
    render();
  } catch (err) {
    showToast(`Could not load votes from Google Sheet: ${err.message}`, true);
  } finally {
    setBusy(false);
  }
}

function showToast(message, isWarning = false) {
  toastEl.textContent = message;
  toastEl.classList.toggle('warning', isWarning);
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('visible');
  }, 3400);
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

function render() {
  const votes = currentVotes;
  const total = votes.length;

  const counts = {
    'victoris-vxi': 0,
    'grand-vitara-cng': 0,
    'e-vitara': 0,
  };

  for (const vote of votes) {
    if (counts[vote.carId] !== undefined) {
      counts[vote.carId] += 1;
    }
  }

  const maxVotes = Math.max(...Object.values(counts));
  const leaders =
    maxVotes > 0
      ? Object.keys(counts).filter((id) => counts[id] === maxVotes)
      : [];

  carCards.forEach((card) => {
    const id = card.dataset.carId;
    const count = counts[id];
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;

    card.querySelector(`[data-count="${id}"]`).textContent =
      count === 1 ? '1 vote' : `${count} votes`;
    card.querySelector(`[data-pct="${id}"]`).textContent = `${pct}%`;
    card.querySelector(`[data-bar="${id}"]`).style.width = `${pct}%`;

    const isLeading =
      maxVotes > 0 && leaders.length === 1 && leaders[0] === id;
    card.classList.toggle('leading', isLeading);
    const flag = card.querySelector('.leading-flag');
    if (flag) flag.hidden = !isLeading;
  });

  if (totalVotesCount) {
    totalVotesCount.textContent = String(total);
  }
  totalVotesLabel.textContent =
    total === 1 ? '1 total vote so far' : `${total} total votes so far`;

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
    empty.textContent = 'No votes yet. Be the first to vote!';
    votesList.appendChild(empty);
    return;
  }

  const ordered = [...votes].reverse();
  for (const vote of ordered) {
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
      // Use text/plain to avoid CORS preflight with Google Apps Script
      const res = await fetch(GOOGLE_SHEET_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ name, carId }),
      });
      const data = await res.json();
      if (!data.ok) {
        throw new Error(data.error || 'Could not save vote.');
      }

      if (data.updated) {
        showToast(
          `Updated ${name}'s vote from ${data.previousCar} to ${CARS[carId].name}.`,
          true
        );
      } else {
        showToast(`Thanks, ${name}! Your vote for ${CARS[carId].name} is saved to Google Sheets.`);
      }

      voterNameInput.value = '';
      await fetchVotes();
    } catch (err) {
      showToast(`Failed to save vote: ${err.message}`, true);
    } finally {
      setBusy(false);
    }
    return;
  }

  // Local fallback mode
  const votes = loadLocalVotes();
  const normalized = name.toLowerCase();
  const existingIndex = votes.findIndex(
    (v) => v.name.toLowerCase() === normalized
  );

  const entry = {
    name,
    carId,
    timestamp: new Date().toISOString(),
  };

  if (existingIndex !== -1) {
    const previousCar = CARS[votes[existingIndex].carId]?.name;
    votes[existingIndex] = entry;
    saveLocalVotes(votes);
    currentVotes = votes;
    render();
    showToast(
      `Updated ${name}'s vote from ${previousCar} to ${CARS[carId].name}.`,
      true
    );
  } else {
    votes.push(entry);
    saveLocalVotes(votes);
    currentVotes = votes;
    render();
    showToast(`Thanks, ${name}! Your vote for ${CARS[carId].name} is saved.`);
  }

  voterNameInput.value = '';
}

voterNameInput.addEventListener('input', () => {
  if (voterNameInput.value.trim()) {
    clearNameError();
  }
});

voteButtons.forEach((btn) => {
  btn.addEventListener('click', () => castVote(btn.dataset.vote));
});

refreshVotesBtn.addEventListener('click', () => {
  fetchVotes();
});

copyResultsBtn.addEventListener('click', async () => {
  const votes = currentVotes;
  if (votes.length === 0) {
    showToast('No votes to copy yet.', true);
    return;
  }

  const counts = {
    'victoris-vxi': 0,
    'grand-vitara-cng': 0,
    'e-vitara': 0,
  };
  votes.forEach((v) => {
    if (counts[v.carId] !== undefined) counts[v.carId] += 1;
  });

  const lines = [
    'Car Poll Results:',
    `- Victoris VXi (₹14.2L): ${counts['victoris-vxi']} vote(s)`,
    `- Delta CNG Grand Vitara (₹14.5L): ${counts['grand-vitara-cng']} vote(s)`,
    `- e Vitara (₹15.5L): ${counts['e-vitara']} vote(s)`,
    '',
    'Votes:',
    ...votes.map((v) => `- ${v.name}: ${CARS[v.carId]?.name || v.carName || v.carId}`),
  ];

  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    showToast('Results copied to clipboard!');
  } catch {
    showToast('Could not copy automatically. Please copy from the list.', true);
  }
});

resetVotesBtn.addEventListener('click', async () => {
  if (currentVotes.length === 0) {
    showToast('There are no votes to reset.', true);
    return;
  }

  if (!confirm('Clear all saved votes? This cannot be undone.')) {
    return;
  }

  if (isSheetEnabled) {
    setBusy(true);
    try {
      const res = await fetch(GOOGLE_SHEET_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'reset' }),
      });
      const data = await res.json();
      if (!data.ok) {
        throw new Error(data.error || 'Could not reset votes.');
      }
      currentVotes = [];
      render();
      showToast('All votes cleared from Google Sheets.');
    } catch (err) {
      showToast(`Failed to reset votes: ${err.message}`, true);
    } finally {
      setBusy(false);
    }
    return;
  }

  saveLocalVotes([]);
  currentVotes = [];
  render();
  showToast('All votes have been cleared.');
});

updateStorageBanner();
fetchVotes();
