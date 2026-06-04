/* ==========================================================================
   ArcadeHub - Complete Ludo Arena Game Engine (Phase 3)
   ========================================================================== */

(function () {
  'use strict';

  // Perimeter Clockwise Track Grid Coordinates (52 cells)
  const TRACK_COORDS = [
    {r:6, c:1}, {r:6, c:2}, {r:6, c:3}, {r:6, c:4}, {r:6, c:5}, // Red path segment
    {r:5, c:6}, {r:4, c:6}, {r:3, c:6}, {r:2, c:6}, {r:1, c:6}, {r:0, c:6},
    {r:0, c:7},
    {r:0, c:8}, {r:1, c:8}, {r:2, c:8}, {r:3, c:8}, {r:4, c:8}, {r:5, c:8}, // Green path segment
    {r:6, c:9}, {r:6, c:10}, {r:6, c:11}, {r:6, c:12}, {r:6, c:13}, {r:6, c:14},
    {r:7, c:14},
    {r:8, c:14}, {r:8, c:13}, {r:8, c:12}, {r:8, c:11}, {r:8, c:10}, {r:8, c:9}, // Yellow path segment
    {r:9, c:8}, {r:10, c:8}, {r:11, c:8}, {r:12, c:8}, {r:13, c:8}, {r:14, c:8},
    {r:14, c:7},
    {r:14, c:6}, {r:13, c:6}, {r:12, c:6}, {r:11, c:6}, {r:10, c:6}, {r:9, c:6}, // Blue path segment
    {r:8, c:5}, {r:8, c:4}, {r:8, c:3}, {r:8, c:2}, {r:8, c:1}, {r:8, c:0},
    {r:7, c:0},
    {r:6, c:0} // Rollover boundary cell back to Red start at {r:6, c:1}
  ];

  // Starting indices per player color base
  const START_TRACK_INDICES = [0, 13, 26, 39]; // Red, Green, Yellow, Blue

  // Star tiles & Start positions mapping for Safe Checks
  const SAFE_TILES = [
    {r:8, c:2}, {r:6, c:12}, {r:2, c:6}, {r:12, c:8}, // Star cells
    {r:6, c:1}, {r:1, c:8}, {r:8, c:13}, {r:13, c:6}  // Colored Start cells
  ];

  window.LudoGame = {
    players: [],
    currentPlayerIdx: 0,
    playerTokens: {},  // Maps playerId -> array of 4 tokens: [ { id: 0, pos: 'base' | 0..56 } ]
    activeRollVal: 0,
    isDiceRolled: false,
    isTokenMoving: false,
    bonusRollAwarded: false,

    init: function (players) {
      this.players = players;
      this.currentPlayerIdx = 0;
      this.activeRollVal = 0;
      this.isDiceRolled = false;
      this.isTokenMoving = false;
      this.bonusRollAwarded = false;
      this.playerTokens = {};

      console.log("Ludo Arena Engine initialized with matchup:", players);

      // Setup 4 tokens per player at starting 'base'
      players.forEach(p => {
        this.playerTokens[p.id] = [
          { id: 0, pos: 'base' },
          { id: 1, pos: 'base' },
          { id: 2, pos: 'base' },
          { id: 3, pos: 'base' }
        ];
      });

      // Render 15x15 Grid Layout
      this.renderLudoBoard();
      
      // Update sidebar matchup dashboards
      this.syncSidePanels();

      // Enable Controls
      const rollBtn = document.getElementById('ludo-dice-roll-btn');
      const instructText = document.getElementById('ludo-instruction-text');
      
      if (rollBtn) {
        rollBtn.disabled = false;
        const newRollBtn = rollBtn.cloneNode(true);
        rollBtn.parentNode.replaceChild(newRollBtn, rollBtn);
        
        newRollBtn.addEventListener('click', () => {
          this.handleDiceRoll();
        });
      }

      if (instructText) {
        instructText.textContent = "Roll the dice to deploy your tokens!";
      }

      // Initial token placement
      this.renderTokenPositions();
    },

    /* ==========================================================================
       Ludo Coordinate & Safe Tile Checks
       ========================================================================== */
    isSafeTile: function (r, c) {
      return SAFE_TILES.some(tile => tile.r === r && tile.c === c);
    },

    getTokenCoordinate: function (playerId, tokenIdx) {
      const pIdx = this.players.findIndex(p => p.id === playerId);
      const colors = ['red', 'green', 'yellow', 'blue'];
      const colorKey = colors[pIdx % 4];
      const pos = this.playerTokens[playerId][tokenIdx].pos;

      if (pos === 'base') {
        return { type: 'base', color: colorKey, slot: tokenIdx + 1 };
      } else if (pos === 56) {
        const homeTriangle = {
          'red': { r: 7, c: 6 },
          'green': { r: 6, c: 7 },
          'yellow': { r: 7, c: 8 },
          'blue': { r: 8, c: 7 }
        };
        return { type: 'home-center', r: homeTriangle[colorKey].r, c: homeTriangle[colorKey].c };
      } else if (pos >= 51 && pos <= 55) {
        const homeRuns = {
          'red': [{r:7, c:1}, {r:7, c:2}, {r:7, c:3}, {r:7, c:4}, {r:7, c:5}],
          'green': [{r:1, c:7}, {r:2, c:7}, {r:3, c:7}, {r:4, c:7}, {r:5, c:7}],
          'yellow': [{r:7, c:13}, {r:7, c:12}, {r:7, c:11}, {r:7, c:10}, {r:7, c:9}],
          'blue': [{r:13, c:7}, {r:12, c:7}, {r:11, c:7}, {r:10, c:7}, {r:9, c:7}]
        };
        const cCoords = homeRuns[colorKey][pos - 51];
        return { type: 'home-run', r: cCoords.r, c: cCoords.c };
      } else {
        const startPerimeterIdx = START_TRACK_INDICES[pIdx % 4];
        const perimeterIdx = (startPerimeterIdx + pos) % 52;
        const cCoords = TRACK_COORDS[perimeterIdx];
        return { type: 'track', r: cCoords.r, c: cCoords.c };
      }
    },

    /* ==========================================================================
       Ludo Grid & Board Builder
       ========================================================================== */
    renderLudoBoard: function () {
      const wrapper = document.getElementById('ludo-board-wrapper');
      if (!wrapper) return;
      
      wrapper.innerHTML = '';
      
      const grid = document.createElement('div');
      grid.className = 'ludo-grid';
      
      for (let r = 0; r < 15; r++) {
        for (let c = 0; c < 15; c++) {
          
          if (r < 6 && c < 6) {
            if (r === 0 && c === 0) grid.appendChild(this.createLudoBase('red', 0, 0));
          } else if (r < 6 && c >= 9) {
            if (r === 0 && c === 9) grid.appendChild(this.createLudoBase('green', 0, 9));
          } else if (r >= 9 && c < 6) {
            if (r === 9 && c === 0) grid.appendChild(this.createLudoBase('blue', 9, 0));
          } else if (r >= 9 && c >= 9) {
            if (r === 9 && c === 9) grid.appendChild(this.createLudoBase('yellow', 9, 9));
          }
          
          else if (r >= 6 && r < 9 && c >= 6 && c < 9) {
            if (r === 6 && c === 6) grid.appendChild(this.createLudoCenterHome());
          }
          
          else {
            grid.appendChild(this.createTrackCell(r, c));
          }
        }
      }
      
      wrapper.appendChild(grid);
    },

    createLudoBase: function (color, r, c) {
      const base = document.createElement('div');
      base.className = `ludo-base ludo-${color}-theme`;
      base.style.gridColumn = `${c + 1} / span 6`;
      base.style.gridRow = `${r + 1} / span 6`;
      
      const inner = document.createElement('div');
      inner.className = 'ludo-base-inner';
      inner.id = `ludo-base-${color}`;
      
      for (let i = 1; i <= 4; i++) {
        const slot = document.createElement('div');
        slot.className = 'ludo-token-home';
        slot.id = `ludo-base-slot-${color}-${i}`;
        inner.appendChild(slot);
      }
      
      base.appendChild(inner);
      return base;
    },

    createLudoCenterHome: function () {
      const center = document.createElement('div');
      center.className = 'ludo-center-home';
      center.style.gridColumn = '7 / span 3';
      center.style.gridRow = '7 / span 3';
      
      const colors = ['red', 'green', 'yellow', 'blue'];
      colors.forEach(col => {
        const tri = document.createElement('div');
        tri.className = `ludo-triangle ludo-${col}-theme`;
        
        if (col === 'red') {
          tri.style.cssText = 'top:0; left:0; width:100%; height:100%; clip-path: polygon(0 0, 50% 50%, 0 100%);';
        } else if (col === 'green') {
          tri.style.cssText = 'top:0; left:0; width:100%; height:100%; clip-path: polygon(0 0, 100% 0, 50% 50%);';
        } else if (col === 'yellow') {
          tri.style.cssText = 'top:0; left:0; width:100%; height:100%; clip-path: polygon(100% 0, 100% 100%, 50% 50%);';
        } else if (col === 'blue') {
          tri.style.cssText = 'top:0; left:0; width:100%; height:100%; clip-path: polygon(0 100%, 100% 100%, 50% 50%);';
        }
        
        center.appendChild(tri);
      });

      return center;
    },

    createTrackCell: function (r, c) {
      const cell = document.createElement('div');
      cell.className = 'ludo-cell';
      cell.id = `ludo-cell-${r}-${c}`;
      cell.setAttribute('data-row', r);
      cell.setAttribute('data-col', c);
      
      if (r === 7 && c >= 1 && c <= 5) cell.classList.add('red-path');
      else if (c === 7 && r >= 1 && r <= 5) cell.classList.add('green-path');
      else if (r === 7 && c >= 9 && c <= 13) cell.classList.add('yellow-path');
      else if (c === 7 && r >= 9 && r <= 13) cell.classList.add('blue-path');
      
      else if (r === 6 && c === 1) cell.classList.add('red-path');
      else if (r === 1 && c === 8) cell.classList.add('green-path');
      else if (r === 8 && c === 13) cell.classList.add('yellow-path');
      else if (r === 13 && c === 6) cell.classList.add('blue-path');
      
      if ((r === 8 && c === 2) || (r === 6 && c === 12) || (r === 2 && c === 6) || (r === 12 && c === 8)) {
        cell.style.backgroundColor = 'var(--glass-border)';
        cell.innerHTML = '<span style="font-size:10px; opacity:0.4;">⭐</span>';
      }

      // Add a flexible inner flex wrapper to beautifully accommodate multiple tokens
      const slotContainer = document.createElement('div');
      slotContainer.className = 'ludo-token-slot-container';
      slotContainer.style.cssText = 'display:flex; flex-wrap:wrap; gap:1px; width:100%; height:100%; align-items:center; justify-content:center; position:absolute; top:0; left:0; z-index:5;';
      cell.appendChild(slotContainer);

      return cell;
    },

    /* ==========================================================================
       Token Positioning & CSS Sync
       ========================================================================== */
    renderTokenPositions: function () {
      // Clean previously drawn tokens on tracks and center home
      document.querySelectorAll('.ludo-token-slot-container').forEach(cont => cont.innerHTML = '');
      document.querySelectorAll('.ludo-center-home .ludo-token').forEach(tok => tok.remove());
      
      // Clean bases slots
      const baseColors = ['red', 'green', 'yellow', 'blue'];
      baseColors.forEach(color => {
        for (let i = 1; i <= 4; i++) {
          const slot = document.getElementById(`ludo-base-slot-${color}-${i}`);
          if (slot) slot.innerHTML = '';
        }
      });

      // Place active players tokens
      this.players.forEach(p => {
        const tokens = this.playerTokens[p.id];
        tokens.forEach(tok => {
          const coord = this.getTokenCoordinate(p.id, tok.id);
          
          const tokenDOM = document.createElement('div');
          tokenDOM.className = 'ludo-token';
          tokenDOM.style.backgroundColor = p.color;
          tokenDOM.setAttribute('data-p-id', p.id);
          tokenDOM.setAttribute('data-tok-id', tok.id);
          tokenDOM.setAttribute('title', `${p.name} #${tok.id + 1}`);

          // Add click handlers directly on tokens
          tokenDOM.addEventListener('click', (e) => {
            e.stopPropagation();
            this.handleTokenSelect(p.id, tok.id);
          });

          if (coord.type === 'base') {
            const slot = document.getElementById(`ludo-base-slot-${coord.color}-${coord.slot}`);
            if (slot) slot.appendChild(tokenDOM);
          } else if (coord.type === 'home-center') {
            // Find center home div
            const centerHome = document.querySelector('.ludo-center-home');
            if (centerHome) {
              // Offset slightly so multiple finished tokens are visible
              tokenDOM.style.position = 'absolute';
              tokenDOM.style.width = '24px';
              tokenDOM.style.height = '24px';
              
              // Place according to color quadrant
              const offsets = {
                'red': 'top: 30%; left: 10%;',
                'green': 'top: 10%; left: 30%;',
                'yellow': 'top: 30%; left: 50%;',
                'blue': 'top: 50%; left: 30%;'
              };
              tokenDOM.style.cssText += offsets[coord.color] || '';
              centerHome.appendChild(tokenDOM);
            }
          } else {
            // Path and Home Runs
            const cell = document.getElementById(`ludo-cell-${coord.r}-${coord.c}`);
            if (cell) {
              const slotCont = cell.querySelector('.ludo-token-slot-container');
              if (slotCont) {
                // Adjust size slightly if stacked
                slotCont.appendChild(tokenDOM);
              }
            }
          }
        });
      });
    },

    /* ==========================================================================
       Dice Roll Mechanics & Movable Checks
       ========================================================================== */
    handleDiceRoll: function () {
      const dice = document.getElementById('ludo-dice-element');
      const rollBtn = document.getElementById('ludo-dice-roll-btn');
      const instructText = document.getElementById('ludo-instruction-text');
      
      if (!dice || rollBtn.disabled || this.isDiceRolled || this.isTokenMoving) return;

      this.isDiceRolled = true;
      rollBtn.disabled = true;
      this.bonusRollAwarded = false;

      window.GameHub.playSound('roll');
      dice.classList.add('rolling');

      setTimeout(() => {
        dice.classList.remove('rolling');
        
        // Output random 1-6
        const rollVal = Math.floor(Math.random() * 6) + 1;
        this.activeRollVal = rollVal;
        dice.querySelector('.face').textContent = rollVal;

        const activePlayer = this.players[this.currentPlayerIdx];
        if (instructText) {
          instructText.textContent = `${activePlayer.name} rolled a ${rollVal}!`;
        }

        // Grant bonus turn if rolled 6
        if (rollVal === 6) {
          this.bonusRollAwarded = true;
        }

        // Check for legally movable tokens
        const movableTokenIds = this.getMovableTokenIds(activePlayer.id, rollVal);
        
        if (movableTokenIds.length === 0) {
          if (instructText) {
            instructText.textContent = `No legal moves! Passing turn...`;
          }
          window.GameHub.playSound('click');

          setTimeout(() => {
            this.activeRollVal = 0;
            this.isDiceRolled = false;
            // Clear bonus turn if no moves were possible
            this.bonusRollAwarded = false;
            this.endTurn();
          }, 1500);
        } else {
          // Highlight movable tokens in grid (bouncing outline)
          this.highlightMovableTokens(activePlayer.id, movableTokenIds);
          if (instructText) {
            instructText.textContent = "Select a bouncing token to move!";
          }
        }

      }, 800);
    },

    getMovableTokenIds: function (playerId, rollVal) {
      const tokens = this.playerTokens[playerId];
      const movableIds = [];

      tokens.forEach(tok => {
        if (tok.pos === 'base') {
          // Releases on 6
          if (rollVal === 6) movableIds.push(tok.id);
        } else if (tok.pos === 56) {
          // Already finished
        } else {
          // Can move if it does not exceed the exact 56 finish line
          if (tok.pos + rollVal <= 56) {
            movableIds.push(tok.id);
          }
        }
      });

      return movableIds;
    },

    highlightMovableTokens: function (playerId, tokenIds) {
      // Find DOM nodes mapping to these active tokens and apply bouncing class
      tokenIds.forEach(tokId => {
        const tokenDOM = document.querySelector(`.ludo-token[data-p-id="${playerId}"][data-tok-id="${tokId}"]`);
        if (tokenDOM) {
          tokenDOM.classList.add('bouncing');
        }
      });
    },

    clearBouncingHighlights: function () {
      document.querySelectorAll('.ludo-token').forEach(t => t.classList.remove('bouncing'));
    },

    /* ==========================================================================
       Token Advanced Click & Hop Animations
       ========================================================================== */
    handleTokenSelect: function (playerId, tokenId) {
      const activePlayer = this.players[this.currentPlayerIdx];
      
      // Filter out invalid clicks
      if (playerId !== activePlayer.id || !this.isDiceRolled || this.isTokenMoving) return;

      const movableTokenIds = this.getMovableTokenIds(playerId, this.activeRollVal);
      if (!movableTokenIds.includes(tokenId)) return;

      // Clean bouncing highlights
      this.clearBouncingHighlights();

      this.isTokenMoving = true;
      this.animateTokenMove(playerId, tokenId, this.activeRollVal);
    },

    animateTokenMove: function (playerId, tokenId, rollVal) {
      const token = this.playerTokens[playerId][tokenId];
      const currentPos = token.pos;
      
      // 1. Release out of base on 6
      if (currentPos === 'base') {
        token.pos = 0; // Places on start perimeter cell
        this.renderTokenPositions();
        window.GameHub.playSound('move');
        
        setTimeout(() => {
          this.evaluateTokenLand(playerId, tokenId);
        }, 300);
        return;
      }

      // 2. Clockwise perimeter step-by-step hops
      const targetPos = currentPos + rollVal;
      let step = currentPos;

      const stepRecursive = () => {
        if (step < targetPos) {
          step++;
          token.pos = step;
          this.renderTokenPositions();
          
          window.GameHub.playSound('move'); // Synth tick per cell jump

          setTimeout(stepRecursive, 150); // Hop transition delay
        } else {
          // Completed steps! Evaluate captures and home pockets
          setTimeout(() => {
            this.evaluateTokenLand(playerId, tokenId);
          }, 200);
        }
      };

      stepRecursive();
    },

    /* ==========================================================================
       Collision/Capture Engine & Turn Management
       ========================================================================== */
    evaluateTokenLand: function (playerId, tokenId) {
      const token = this.playerTokens[playerId][tokenId];
      const pos = token.pos;

      // 1. Check if token reached home pocket (exact 56)
      if (pos === 56) {
        window.GameHub.playSound('win'); // Ascent chime
        this.bonusRollAwarded = true;    // Award extra turn on finish!
        
        // Check for global Victory
        if (this.checkPlayerFinishedAll(playerId)) {
          const winner = this.players.find(p => p.id === playerId);
          window.GameHub.registerWin(winner.name);
          this.isTokenMoving = false;
          return;
        }
      } 
      
      // 2. Normal cell land checks (captures & collisions)
      else {
        const coord = this.getTokenCoordinate(playerId, tokenId);
        
        if (coord.type === 'track' && !this.isSafeTile(coord.r, coord.c)) {
          // Search for occupant opponent tokens
          let captured = false;
          
          for (let enemyId in this.playerTokens) {
            if (enemyId === playerId) continue; // Skip allies
            
            const enemyTokens = this.playerTokens[enemyId];
            enemyTokens.forEach(enemyTok => {
              if (enemyTok.pos === 'base' || enemyTok.pos === 56) return;
              
              const enemyCoord = this.getTokenCoordinate(enemyId, enemyTok.id);
              if (enemyCoord.r === coord.r && enemyCoord.c === coord.c) {
                // KNOCKOUT! Opponent token knocked back to base!
                enemyTok.pos = 'base';
                captured = true;
                
                // Play synthesised capture FX
                window.GameHub.playSound('snake');
              }
            });
          }

          if (captured) {
            this.bonusRollAwarded = true; // Award bonus roll on capture!
            const instructText = document.getElementById('ludo-instruction-text');
            if (instructText) {
              instructText.textContent = "KO! Opponent sent to base. Extra roll awarded!";
            }
            this.renderTokenPositions();
          }
        }
      }

      // Conclude active actions
      this.isTokenMoving = false;
      this.isDiceRolled = false;
      this.activeRollVal = 0;

      // Handle next turns
      if (this.bonusRollAwarded) {
        // Roll again! Retain turn index, prompt next dice
        this.bonusRollAwarded = false;
        this.syncSidePanels();
        
        const rollBtn = document.getElementById('ludo-dice-roll-btn');
        if (rollBtn) rollBtn.disabled = false;
        
        const instructText = document.getElementById('ludo-instruction-text');
        if (instructText && instructText.textContent !== "KO! Opponent sent to base. Extra roll awarded!") {
          instructText.textContent = "Six / Capture! Roll again.";
        }
      } else {
        this.endTurn();
      }
    },

    checkPlayerFinishedAll: function (playerId) {
      return this.playerTokens[playerId].every(tok => tok.pos === 56);
    },

    endTurn: function () {
      // Clockwise transition
      this.currentPlayerIdx = (this.currentPlayerIdx + 1) % this.players.length;
      this.syncSidePanels();

      // Clear indicators
      this.isDiceRolled = false;
      this.isTokenMoving = false;
      
      const rollBtn = document.getElementById('ludo-dice-roll-btn');
      if (rollBtn) rollBtn.disabled = false;
      
      const instructText = document.getElementById('ludo-instruction-text');
      if (instructText) {
        const nextPlayer = this.players[this.currentPlayerIdx];
        instructText.textContent = `Turn: ${nextPlayer.name}. Roll the dice!`;
      }
    },

    syncSidePanels: function () {
      const listContainer = document.getElementById('ludo-players-list');
      const turnDot = document.querySelector('#ludo-turn-indicator .turn-dot');
      const turnText = document.querySelector('#ludo-turn-indicator .turn-text');
      
      if (!listContainer) return;
      
      listContainer.innerHTML = '';
      
      this.players.forEach((p, idx) => {
        const isActive = (idx === this.currentPlayerIdx);
        const tokens = this.playerTokens[p.id] || [];
        const finishedCount = tokens.filter(t => t.pos === 56).length;
        
        const row = document.createElement('div');
        row.className = `turn-player-row ${isActive ? 'active' : ''}`;
        
        row.innerHTML = `
          <div class="player-identity">
            <span style="font-size:18px; margin-right:4px;">${p.avatar}</span>
            <div class="player-color-chip" style="background-color: ${p.color};"></div>
            <span class="player-name-lbl">${p.name} (${finishedCount}/4 Home)</span>
          </div>
          <span class="player-status-badge ${isActive ? 'active-indicator' : 'waiting-indicator'}">
            ${isActive ? 'Active' : 'Wait'}
          </span>
        `;
        listContainer.appendChild(row);
        
        if (isActive) {
          if (turnDot) turnDot.style.backgroundColor = p.color;
          if (turnText) {
            turnText.textContent = this.isTokenMoving ? "Advancing..." : `Turn: ${p.name}`;
          }
        }
      });
    }
  };

})();
