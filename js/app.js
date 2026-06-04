/* ==========================================================================
   ArcadeHub - Core Application & Routing Coordinator
   ========================================================================== */

(function () {
  'use strict';

  // Global Hub Interface for game engines to communicate with the main dashboard
  window.GameHub = {
    activePlayers: [],
    currentGameId: null,
    settings: {
      theme: 'dark',
      sound: true
    },
    
    // Web Audio FX Player
    playSound: function (type) {
      if (!this.settings.sound) return;
      playSynthesizedSound(type);
    },

    // Bridge to log a victory
    registerWin: function (winnerName) {
      this.playSound('win');
      
      // Update LocalStorage stats
      let stats = getStoredData('arcade_stats') || {};
      let history = getStoredData('arcade_history') || [];

      // Update played count
      stats.gamesPlayed = (stats.gamesPlayed || 0) + 1;
      
      // Update individual player scores
      if (!stats.players) stats.players = {};
      
      // Track players list
      this.activePlayers.forEach(p => {
        if (!stats.players[p.name]) {
          stats.players[p.name] = { name: p.name, avatar: p.avatar, wins: 0, streak: 0 };
        }
      });

      if (winnerName && stats.players[winnerName]) {
        stats.players[winnerName].wins += 1;
        stats.players[winnerName].streak += 1;
        // Update global user stats if winner is the main guest/first player
        if (winnerName === this.activePlayers[0].name) {
          stats.userWinStreak = (stats.userWinStreak || 0) + 1;
        }
      }

      // Reset streak for losers in this session
      this.activePlayers.forEach(p => {
        if (p.name !== winnerName && stats.players[p.name]) {
          stats.players[p.name].streak = 0;
        }
      });

      // Log battle history
      const matchLog = {
        id: 'match_' + Date.now(),
        gameId: this.currentGameId,
        players: this.activePlayers.map(p => p.name),
        winner: winnerName || 'Draw',
        timestamp: new Date().toLocaleString()
      };
      history.unshift(matchLog); // Prepend

      // Save back to LocalStorage
      setStoredData('arcade_stats', stats);
      setStoredData('arcade_history', history);

      // Show Win Modal / Screen Notification
      showVictoryMessage(winnerName, this.currentGameId);
      
      // Refresh statistics UI
      syncDashboardUI();
    }
  };

  /* ==========================================================================
     1. Web Audio Synthesizer (Zero Dependency Audio Engine)
     ========================================================================== */
  let audioCtx = null;

  function initAudioContext() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
  }

  function playSynthesizedSound(type) {
    try {
      initAudioContext();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      const now = audioCtx.currentTime;

      switch (type) {
        case 'hover':
          osc.type = 'sine';
          osc.frequency.setValueAtTime(400, now);
          osc.frequency.exponentialRampToValueAtTime(600, now + 0.1);
          gain.gain.setValueAtTime(0.02, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
          osc.start(now);
          osc.stop(now + 0.1);
          break;

        case 'click':
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(150, now);
          osc.frequency.exponentialRampToValueAtTime(50, now + 0.08);
          gain.gain.setValueAtTime(0.1, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          osc.start(now);
          osc.stop(now + 0.08);
          break;

        case 'roll':
          // Rapid vibration beep simulating dice shake
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(300, now);
          osc.frequency.linearRampToValueAtTime(100, now + 0.35);
          // Modulate pitch dynamically for a rumble
          for (let i = 0; i < 6; i++) {
            osc.frequency.setValueAtTime(150 + (i * 80), now + (i * 0.05));
          }
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
          osc.start(now);
          osc.stop(now + 0.35);
          break;

        case 'move':
          osc.type = 'sine';
          osc.frequency.setValueAtTime(523.25, now); // C5 note
          osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.12); // E5 note
          gain.gain.setValueAtTime(0.05, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          osc.start(now);
          osc.stop(now + 0.15);
          break;

        case 'capture':
          // Sharp percussive crunch for capturing a piece
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(800, now);
          osc.frequency.exponentialRampToValueAtTime(120, now + 0.18);
          gain.gain.setValueAtTime(0.1, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.2);
          break;


        case 'snake':
          // Decrescendo sliding frequency beep
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(440, now);
          osc.frequency.linearRampToValueAtTime(80, now + 0.5);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
          osc.start(now);
          osc.stop(now + 0.5);
          break;

        case 'win':
          // Retro energetic fanfare C4 -> E4 -> G4 -> C5
          const notes = [261.63, 329.63, 392.00, 523.25];
          const durations = [0.12, 0.12, 0.12, 0.4];
          let startOffset = 0;

          notes.forEach((freq, idx) => {
            const singleOsc = audioCtx.createOscillator();
            const singleGain = audioCtx.createGain();
            singleOsc.connect(singleGain);
            singleGain.connect(audioCtx.destination);
            
            singleOsc.type = 'square';
            singleOsc.frequency.setValueAtTime(freq, now + startOffset);
            singleGain.gain.setValueAtTime(0.04, now + startOffset);
            singleGain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + durations[idx]);
            
            singleOsc.start(now + startOffset);
            singleOsc.stop(now + startOffset + durations[idx]);
            startOffset += 0.12;
          });
          break;
      }
    } catch (e) {
      console.warn("Audio synthesis block: Browser policy restriction.", e);
    }
  }

  /* ==========================================================================
     2. LocalStorage & Cookies Sync Helpers (1-Year Mirroring)
     ========================================================================== */
  function setCookie(name, value, days) {
    let expires = "";
    if (days) {
      let date = new Date();
      date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
      expires = "; expires=" + date.toUTCString();
    }
    document.cookie = name + "=" + encodeURIComponent(JSON.stringify(value)) + expires + "; path=/; SameSite=Lax";
  }

  function getCookie(name) {
    let nameEQ = name + "=";
    let ca = document.cookie.split(';');
    for (let i = 0; i < ca.length; i++) {
      let c = ca[i].trim();
      if (c.indexOf(nameEQ) === 0) {
        try {
          return JSON.parse(decodeURIComponent(c.substring(nameEQ.length, c.length)));
        } catch (e) {
          return null;
        }
      }
    }
    return null;
  }

  function getStoredData(key) {
    try {
      // First try LocalStorage
      let data = localStorage.getItem(key);
      if (data) return JSON.parse(data);
      
      // Fallback/Mirror to Cookies
      let cookieData = getCookie(key);
      if (cookieData) {
        // Restore LocalStorage mirror
        localStorage.setItem(key, JSON.stringify(cookieData));
        return cookieData;
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  function setStoredData(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      setCookie(key, value, 365); // Mirror for 1-year (365 days) period!
    } catch (e) {
      console.error("Storage write error", e);
    }
  }

  /* ==========================================================================
     3. State & Element Selection
     ========================================================================== */
  const elements = {
    // Nav items
    navItems: document.querySelectorAll('.nav-item'),
    panels: document.querySelectorAll('.view-panel'),
    
    // Sidebar
    sidebar: document.getElementById('app-sidebar'),
    sidebarToggle: document.getElementById('sidebar-toggle'),
    mobileMenuBtn: document.getElementById('mobile-menu-trigger'),
    themeCheckbox: document.getElementById('theme-toggle-cb'),
    soundCheckbox: document.getElementById('sound-toggle-cb'),
    btnResetData: document.getElementById('btn-reset-data'),
    
    // Header Stats
    headerGamesPlayed: document.getElementById('header-games-played'),
    headerWinStreak: document.getElementById('header-win-streak'),
    currentDate: document.getElementById('current-date'),
    
    // Dashboard Components
    heroActionBtn: document.getElementById('hero-action-btn'),
    gameCards: document.querySelectorAll('.game-card'),
    dbLeaderboard: document.getElementById('dashboard-leaderboard-table').querySelector('tbody'),
    dbHistory: document.getElementById('dashboard-history-list'),
    
    // Full Scoreboard Components
    fullLeaderboard: document.getElementById('full-leaderboard-table').querySelector('tbody'),
    fullHistory: document.getElementById('full-history-list'),
    btnPurgeStats: document.getElementById('btn-clear-stats-full'),
    
    // Player Setup Modal
    modal: document.getElementById('player-setup-modal'),
    modalClose: document.getElementById('modal-close'),
    modalCancel: document.getElementById('modal-cancel-btn'),
    modalStart: document.getElementById('modal-start-btn'),
    modalTitle: document.getElementById('modal-game-title'),
    btnCountOptions: document.querySelectorAll('.btn-count-opt'),
    btnCount3: document.getElementById('btn-count-3'),
    btnCount4: document.getElementById('btn-count-4'),
    formsWrapper: document.getElementById('players-forms-wrapper'),
    
    // Custom Profile details
    userAvatar: document.getElementById('global-user-avatar'),
    userName: document.getElementById('global-user-name'),
    
    // Common Game Controllers
    backLobbyBtns: document.querySelectorAll('.btn-back-home'),
    restartGameBtns: document.querySelectorAll('.btn-reset-game')
  };

  // Color chips database
  const PRESET_COLORS = [
    'hsl(350, 75%, 55%)',  // Ruby Red
    'hsl(150, 75%, 45%)',  // Emerald Green
    'hsl(200, 85%, 55%)',  // Cyber Blue
    'hsl(42, 95%, 50%)',   // Ludo Gold
    'hsl(275, 85%, 60%)',  // Royal Purple
    'hsl(25, 95%, 55%)'    // Neon Orange
  ];

  // Emojis lists
  const PRESET_AVATARS = ['🏆', '👾', '🦊', '🦁', '🦉', '🍕', '🚀', '🔥', '🧿', '👑', '⚡', '🛸'];

  let activeSetupGame = null;
  let activePlayerCount = 2;
  const playerFormState = [
    { name: 'Player 1', color: PRESET_COLORS[0], avatar: '👾' },
    { name: 'Player 2', color: PRESET_COLORS[2], avatar: '🦊' },
    { name: 'Player 3', color: PRESET_COLORS[1], avatar: '🦁' },
    { name: 'Player 4', color: PRESET_COLORS[3], avatar: '👑' }
  ];

  /* ==========================================================================
     4. App Initialization & Event Listeners
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    initApp();
  });

  function initApp() {
    // 1. Setup system states
    const stats = getStoredData('arcade_stats') || {};
    
    // Date header display
    const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    elements.currentDate.textContent = new Date().toLocaleDateString('en-US', dateOptions);

    // Initial Sync
    syncDashboardUI();

    // 2. Event Handlers setup
    setupRoutingListeners();
    setupSidebarToggleListeners();
    setupDashboardCardListeners();
    setupPlayerModalListeners();
    setupSettingsListeners();
    setupGameHeaderCommonListeners();
  }

  /* ==========================================================================
     5. SPA Router Logic
     ========================================================================== */
  function navigateToView(viewId) {
    elements.panels.forEach(p => {
      p.classList.remove('active');
    });

    const targetPanel = document.getElementById('view-' + viewId);
    if (targetPanel) {
      targetPanel.classList.add('active');
    }

    // Sidebar active highlighting
    elements.navItems.forEach(item => {
      if (item.getAttribute('data-view') === viewId) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // Auto-close sidebar drawer on mobile after clicks
    if (elements.sidebar.classList.contains('mobile-open')) {
      elements.sidebar.classList.remove('mobile-open');
    }

    window.GameHub.playSound('click');
  }

  function setupRoutingListeners() {
    elements.navItems.forEach(item => {
      item.addEventListener('click', () => {
        const view = item.getAttribute('data-view');
        navigateToView(view);
      });
    });

    // Scoreboard shortcuts on dashboard
    document.querySelectorAll('[data-view-btn]').forEach(btn => {
      btn.addEventListener('click', () => {
        const view = btn.getAttribute('data-view-btn');
        navigateToView(view);
      });
    });
  }

  /* ==========================================================================
     6. Collapsible Sidebar UI Controller
     ========================================================================== */
  function setupSidebarToggleListeners() {
    elements.sidebarToggle.addEventListener('click', () => {
      elements.sidebar.classList.toggle('mobile-open');
    });

    elements.mobileMenuBtn.addEventListener('click', () => {
      elements.sidebar.classList.add('mobile-open');
      window.GameHub.playSound('click');
    });

    // Dynamic hover click playbacks
    elements.navItems.forEach(item => {
      item.addEventListener('mouseenter', () => {
        window.GameHub.playSound('hover');
      });
    });
  }

  /* ==========================================================================
     7. Live Dashboard Statistics Synchronizer
     ========================================================================== */
  function syncDashboardUI() {
    const stats = getStoredData('arcade_stats') || { gamesPlayed: 0, userWinStreak: 0, players: {} };
    const history = getStoredData('arcade_history') || [];

    // Main header metrics
    elements.headerGamesPlayed.textContent = stats.gamesPlayed || 0;
    elements.headerWinStreak.textContent = stats.userWinStreak || 0;

    // Local profile header syncing
    const playersList = Object.values(stats.players || {});
    if (playersList.length > 0) {
      // Sort by wins to get top user
      playersList.sort((a,b) => b.wins - a.wins);
      elements.userName.textContent = playersList[0].name;
      elements.userAvatar.textContent = playersList[0].avatar;
    } else {
      elements.userName.textContent = 'Guest Player';
      elements.userAvatar.textContent = '🏆';
    }

    // Build Dashboards and Scoreboard tables
    buildLeaderboardTables(playersList);
    buildHistoryLists(history);
  }

  function buildLeaderboardTables(players) {
    // Sort players desc wins
    const sorted = [...players].sort((a, b) => b.wins - a.wins);
    
    const rows = sorted.map((p, idx) => {
      const rank = idx + 1;
      let badgeClass = 'rank-other';
      if (rank === 1) badgeClass = 'rank-1';
      else if (rank === 2) badgeClass = 'rank-2';
      else if (rank === 3) badgeClass = 'rank-3';

      return `
        <tr>
          <td><span class="rank-badge ${badgeClass}">${rank}</span></td>
          <td><span style="font-size:20px;">${p.avatar || '👾'}</span></td>
          <td><strong>${p.name}</strong></td>
          <td><span class="player-wins-stat" style="color:var(--accent-emerald); font-weight:700;">${p.wins} wins</span></td>
          <td>🔥 ${p.streak || 0}</td>
        </tr>
      `;
    }).join('');

    const emptyRow = `<tr class="empty-row"><td colspan="5">Play games to populate ranks!</td></tr>`;
    
    // Dashboard Mini Table
    const miniRows = sorted.slice(0, 3).map((p, idx) => {
      const rank = idx + 1;
      let badgeClass = 'rank-other';
      if (rank === 1) badgeClass = 'rank-1';
      else if (rank === 2) badgeClass = 'rank-2';
      else if (rank === 3) badgeClass = 'rank-3';

      return `
        <tr>
          <td><span class="rank-badge ${badgeClass}">${rank}</span></td>
          <td><strong>${p.name}</strong></td>
          <td>${p.wins}</td>
          <td>🔥 ${p.streak || 0}</td>
        </tr>
      `;
    }).join('');

    const miniEmpty = `<tr class="empty-row"><td colspan="4">No players registered yet!</td></tr>`;

    elements.dbLeaderboard.innerHTML = miniRows || miniEmpty;
    elements.fullLeaderboard.innerHTML = rows || emptyRow;
  }

  function buildHistoryLists(history) {
    if (history.length === 0) {
      const emptyHtml = `<div class="empty-history">No matches logged in this session.</div>`;
      elements.dbHistory.innerHTML = emptyHtml;
      elements.fullHistory.innerHTML = emptyHtml;
      return;
    }

    const gameNames = {
      'snake-ladder': { title: 'Snake & Ladder', icon: '🐍' },
      'ludo': { title: 'Ludo Arena', icon: '👑' },
      'tictactoe': { title: 'Tic Tac Toe', icon: '❌' },
      'chess': { title: 'Classic Chess', icon: '♟️' }
    };

    const itemsHtml = history.map(item => {
      const game = gameNames[item.gameId] || { title: 'Tabletop', icon: '🎲' };
      const outcome = item.winner === 'Draw' ? 'No winner (Draw)' : `${item.winner} won!`;
      const isWinner = item.winner !== 'Draw';
      
      return `
        <div class="history-item">
          <div class="history-icon-name">
            <div class="history-game-icon">${game.icon}</div>
            <div class="history-details">
              <span class="history-game-title">${game.title}</span>
              <span class="history-time">${item.timestamp}</span>
            </div>
          </div>
          <div class="history-outcome">
            <span class="history-winner" style="${!isWinner ? 'color:var(--text-secondary);' : ''}">${outcome}</span>
            <span class="history-players-summary">${item.players.join(', ')}</span>
          </div>
        </div>
      `;
    }).join('');

    elements.dbHistory.innerHTML = itemsHtml;
    elements.fullHistory.innerHTML = itemsHtml;
  }

  /* ==========================================================================
     8. Card Event Handlers & Game Triggers
     ========================================================================== */
  function setupDashboardCardListeners() {
    elements.gameCards.forEach(card => {
      card.addEventListener('mouseenter', () => {
        window.GameHub.playSound('hover');
      });

      card.addEventListener('click', () => {
        const gameId = card.getAttribute('data-game');
        triggerGameRegistration(gameId);
      });
    });

    // Central dashboard hero action triggers Snake & Ladder setup
    elements.heroActionBtn.addEventListener('click', () => {
      triggerGameRegistration('snake-ladder');
    });
  }

  function triggerGameRegistration(gameId) {
    activeSetupGame = gameId;
    
    // Set Modal Game Header Title
    const titles = {
      'snake-ladder': 'Snake & Ladder Registration',
      'ludo': 'Ludo Match Setup',
      'tictactoe': 'Tic Tac Toe Round Registration',
      'chess': 'Chess Battle Alignment'
    };
    elements.modalTitle.textContent = titles[gameId] || 'Match Registration';

    // Constrain counts for TicTacToe and Chess (Only 2 players allowed)
    if (gameId === 'tictactoe' || gameId === 'chess') {
      activePlayerCount = 2;
      elements.btnCount3.disabled = true;
      elements.btnCount4.disabled = true;
      
      // Select 2 players count
      elements.btnCountOptions.forEach(opt => {
        if (opt.getAttribute('data-count') === '2') opt.classList.add('active');
        else opt.classList.remove('active');
      });
    } else {
      elements.btnCount3.disabled = false;
      elements.btnCount4.disabled = false;
    }

    // Refresh forms inside Modal
    buildModalPlayersForms();

    // Trigger Modal Slide-in
    elements.modal.classList.add('open');
    window.GameHub.playSound('click');
  }

  /* ==========================================================================
     9. Dynamic Setup Modal Form Builder
     ========================================================================== */
  function buildModalPlayersForms() {
    elements.formsWrapper.innerHTML = '';

    for (let i = 0; i < activePlayerCount; i++) {
      const state = playerFormState[i];
      const formCard = document.createElement('div');
      formCard.className = 'player-config-card';

      formCard.innerHTML = `
        <div class="config-header">
          <span class="config-color-indicator" style="background-color: ${state.color};"></span>
          <span>Player ${i + 1} Profile</span>
        </div>
        
        <div class="config-row">
          <button class="avatar-select-btn" id="avatar-sel-${i}" type="button">${state.avatar}</button>
          <input type="text" class="player-name-input" id="name-input-${i}" value="${state.name}" placeholder="Player Name" maxlength="15">
        </div>

        <div class="colors-picker-row">
          ${PRESET_COLORS.map(color => `
            <div class="color-option ${state.color === color ? 'selected' : ''}" 
                 style="background-color: ${color};" 
                 data-color="${color}" 
                 data-p-idx="${i}">
            </div>
          `).join('')}
        </div>
      `;

      elements.formsWrapper.appendChild(formCard);

      // Handle Avatar button selection overlay
      const avatarBtn = formCard.querySelector(`#avatar-sel-${i}`);
      avatarBtn.addEventListener('click', (e) => {
        toggleAvatarSelectionMenu(avatarBtn, i);
      });

      // Color selection toggle listener
      const colorChips = formCard.querySelectorAll('.color-option');
      colorChips.forEach(chip => {
        chip.addEventListener('click', () => {
          const colorVal = chip.getAttribute('data-color');
          
          // Clear selected indicators in this card
          colorChips.forEach(c => c.classList.remove('selected'));
          chip.classList.add('selected');

          // Update state and border glows
          playerFormState[i].color = colorVal;
          formCard.querySelector('.config-color-indicator').style.backgroundColor = colorVal;
          window.GameHub.playSound('click');
        });
      });
    }
  }

  function toggleAvatarSelectionMenu(anchorBtn, playerIndex) {
    // Remove if there is an existing overlay
    const currentOverlay = document.querySelector('.avatar-selection-overlay');
    if (currentOverlay) {
      currentOverlay.remove();
      // If we clicked the same anchor button, it toggles off
      if (currentOverlay.getAttribute('data-p-anchor') === String(playerIndex)) return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'avatar-selection-overlay';
    overlay.setAttribute('data-p-anchor', playerIndex);

    overlay.innerHTML = PRESET_AVATARS.map(avatar => `
      <div class="avatar-bubble">${avatar}</div>
    `).join('');

    anchorBtn.parentNode.parentNode.appendChild(overlay);

    overlay.querySelectorAll('.avatar-bubble').forEach(bubble => {
      bubble.addEventListener('click', () => {
        const selectedEmoji = bubble.textContent;
        playerFormState[playerIndex].avatar = selectedEmoji;
        anchorBtn.textContent = selectedEmoji;
        overlay.remove();
        window.GameHub.playSound('click');
      });
    });
  }

  function setupPlayerModalListeners() {
    // Bot Toggle event listener
    const botToggle = document.getElementById('bot-toggle-cb');
    const botDiffContainer = document.getElementById('bot-difficulty-container');
    
    botToggle.addEventListener('change', (e) => {
      botDiffContainer.style.display = e.target.checked ? 'block' : 'none';
      if (e.target.checked) {
        // Bots are strictly Player 2 (Force 2 Players mode)
        activePlayerCount = 2;
        elements.btnCountOptions.forEach(opt => {
          if (opt.getAttribute('data-count') === '2') opt.classList.add('active');
          else opt.classList.remove('active');
        });
        elements.btnCount3.disabled = true;
        elements.btnCount4.disabled = true;
      } else {
        // Re-enable counts unless chess/tictactoe
        if (activeSetupGame !== 'tictactoe' && activeSetupGame !== 'chess') {
          elements.btnCount3.disabled = false;
          elements.btnCount4.disabled = false;
        }
      }
      buildModalPlayersForms();
      window.GameHub.playSound('click');
    });

    // Count selectors
    elements.btnCountOptions.forEach(btn => {
      btn.addEventListener('click', () => {
        if (botToggle.checked) {
          alert("Play vs Computer is constrained to 2 players (You vs Bot)!");
          return;
        }
        const count = parseInt(btn.getAttribute('data-count'), 10);
        activePlayerCount = count;

        elements.btnCountOptions.forEach(opt => opt.classList.remove('active'));
        btn.classList.add('active');

        // Rebuild dynamic Forms
        buildModalPlayersForms();
        window.GameHub.playSound('click');
      });
    });

    // Close buttons
    const closeModal = () => {
      elements.modal.classList.remove('open');
      // Clean overlay
      const currentOverlay = document.querySelector('.avatar-selection-overlay');
      if (currentOverlay) currentOverlay.remove();
    };

    elements.modalClose.addEventListener('click', closeModal);
    elements.modalCancel.addEventListener('click', closeModal);

    // Save & Launch Game
    elements.modalStart.addEventListener('click', () => {
      launchSelectedGame();
    });
  }

  /* ==========================================================================
     10. Dynamic Game Launch Portal
     ========================================================================== */
  function launchSelectedGame() {
    const finalPlayers = [];
    const usedNames = new Set();
    const usedColors = new Set();
    
    const botToggle = document.getElementById('bot-toggle-cb');
    const botDiff = document.getElementById('bot-difficulty-sel').value;
    const isBotMode = botToggle && botToggle.checked;

    for (let i = 0; i < activePlayerCount; i++) {
      let nameVal;
      let colorVal = playerFormState[i].color;
      let avatarVal = playerFormState[i].avatar;
      
      if (isBotMode && i === 1) {
        // Player 2 is CPU Bot!
        const diffNames = { lower: 'Easy CPU', intermediate: 'Medium CPU', high: 'Master CPU' };
        nameVal = diffNames[botDiff];
        avatarVal = '👾';
      } else {
        const nameInput = document.getElementById(`name-input-${i}`);
        nameVal = nameInput ? nameInput.value.trim() : `Player ${i+1}`;
        if (!nameVal) nameVal = `Player ${i+1}`;
      }
      
      if (usedNames.has(nameVal.toLowerCase())) {
        alert("Player names must be unique to avoid scoreboard overlap!");
        return;
      }
      usedNames.add(nameVal.toLowerCase());

      if (usedColors.has(colorVal)) {
        alert("Please pick unique colors for your player tokens!");
        return;
      }
      usedColors.add(colorVal);

      finalPlayers.push({
        id: `p_${i + 1}`,
        name: nameVal,
        color: colorVal,
        avatar: avatarVal,
        isBot: (isBotMode && i === 1),
        difficulty: (isBotMode && i === 1) ? botDiff : null
      });

      if (!(isBotMode && i === 1)) {
        playerFormState[i].name = nameVal;
      }
    }

    // Set GameHub Global States
    window.GameHub.activePlayers = finalPlayers;
    window.GameHub.currentGameId = activeSetupGame;

    // Play starting battle sound
    window.GameHub.playSound('win');

    // Close modal
    elements.modal.classList.remove('open');
    
    // Clear bot toggle checked state for next launches
    botToggle.checked = false;
    document.getElementById('bot-difficulty-container').style.display = 'none';

    // Route view to target game view panel
    navigateToView(`game-${activeSetupGame}`);

    // Boot targeted game logic!
    triggerGameEngineInit(activeSetupGame, finalPlayers);
  }

  function triggerGameEngineInit(gameId, players) {
    const engines = {
      'snake-ladder': window.SnakeLadderGame,
      'ludo': window.LudoGame,
      'tictactoe': window.TicTacToeGame,
      'chess': window.ChessGame
    };

    const targetEngine = engines[gameId];
    if (targetEngine && typeof targetEngine.init === 'function') {
      targetEngine.init(players);
    } else {
      console.warn(`Game engine [${gameId}] is not loaded yet or missing init method.`);
    }
  }

  /* ==========================================================================
     11. Global Layout Settings Handlers (Audio & Theme)
     ========================================================================== */
  function setupSettingsListeners() {
    // 1. Dark/Light Theme Switching
    elements.themeCheckbox.addEventListener('change', (e) => {
      const mode = e.target.checked ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', mode);
      window.GameHub.settings.theme = mode;
      window.GameHub.playSound('click');
    });

    // 2. Audio Effects Muting
    elements.soundCheckbox.addEventListener('change', (e) => {
      window.GameHub.settings.sound = e.target.checked;
      if (e.target.checked) {
        initAudioContext();
        window.GameHub.playSound('click');
      }
    });

    // 3. Clear LocalStorage and Cookie stats
    const clearDatabase = () => {
      if (confirm("Are you sure you want to purge all game stats, win history, and player profiles? This cannot be undone.")) {
        localStorage.removeItem('arcade_stats');
        localStorage.removeItem('arcade_history');
        // Clear cookies
        setCookie('arcade_stats', '', -1);
        setCookie('arcade_history', '', -1);
        syncDashboardUI();
        window.GameHub.playSound('snake');
      }
    };

    elements.btnResetData.addEventListener('click', clearDatabase);
    elements.btnPurgeStats.addEventListener('click', clearDatabase);
  }

  function setupGameHeaderCommonListeners() {
    // Back lobby actions
    elements.backLobbyBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        // Stop chess clocks if leaving chess
        if (window.ChessGame && window.ChessGame.clockIntervalId) {
          window.ChessGame.stopClock();
        }
        navigateToView('dashboard');
      });
    });

    // Restart game actions
    elements.restartGameBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const gameId = btn.getAttribute('data-game');
        if (confirm("Do you want to reset the current match state? Player names will remain configured.")) {
          window.GameHub.playSound('win');
          triggerGameEngineInit(gameId, window.GameHub.activePlayers);
        }
      });
    });
  }

  /* ==========================================================================
     12. Scoreboard & Victory Modal Overlay Display
     ========================================================================== */
  function showVictoryMessage(winnerName, gameId) {
    const titles = {
      'snake-ladder': 'Snake & Ladder Victory!',
      'ludo': 'Ludo Conquest!',
      'tictactoe': 'Tic Tac Toe Round Clear!',
      'chess': 'Checkmate Champion!'
    };

    const title = (!winnerName || winnerName === 'Draw') 
      ? (gameId === 'chess' ? 'Stalemate!' : (titles[gameId] || 'Match Complete!'))
      : (titles[gameId] || 'Match Victor!');
    const message = (!winnerName || winnerName === 'Draw')
      ? `A spectacular draw! Strategic genius on both sides.`
      : `Hats off! 🥳 <strong>${winnerName}</strong> outperformed the rivals to secure the crown.`;

    // Visual Alert overlay creation dynamically
    const alertOverlay = document.createElement('div');
    alertOverlay.className = 'modal-backdrop open';
    alertOverlay.style.zIndex = '300';

    alertOverlay.innerHTML = `
      <div class="modal-container" style="max-width:400px; text-align:center;">
        <div class="modal-body" style="padding: 40px 24px 30px;">
          <div style="font-size: 64px; margin-bottom: 16px; animation: float 3s infinite ease-in-out;">👑</div>
          <h2 style="font-size:24px; color:var(--text-primary); margin-bottom:12px;">${title}</h2>
          <p style="font-size:14px; color:var(--text-secondary); line-height:1.6; margin-bottom:24px;">${message}</p>
          <button class="btn btn-primary btn-block" id="alert-ok-btn">Return to Lobby</button>
        </div>
      </div>
    `;

    document.body.appendChild(alertOverlay);

    alertOverlay.querySelector('#alert-ok-btn').addEventListener('click', () => {
      alertOverlay.remove();
      // Stop chess clocks if active
      if (window.ChessGame && window.ChessGame.clockIntervalId) {
        window.ChessGame.stopClock();
      }
      navigateToView('dashboard');
    });
  }

})();
