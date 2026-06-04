/* ==========================================================================
   ArcadeHub - Complete Snake & Ladder Game Engine (Phase 2)
   ========================================================================== */

(function () {
  'use strict';

  // Game Rule Mappings
  const LADDERS = {
    4: 14,
    9: 31,
    20: 38,
    28: 84,
    40: 59,
    51: 67,
    63: 81,
    71: 91
  };

  const SNAKES = {
    17: 7,
    54: 34,
    62: 19,
    64: 60,
    87: 36,
    93: 73,
    95: 75,
    99: 78
  };

  window.SnakeLadderGame = {
    players: [],
    currentPlayerIdx: 0,
    playerPositions: {}, // Maps player ID (e.g. 'p_1') -> cell index (1 to 100)
    isMoving: false,     // Locking flag to prevent rolling while tokens are moving
    resizeHandler: null,

    init: function (players) {
      this.players = players;
      this.currentPlayerIdx = 0;
      this.isMoving = false;
      this.playerPositions = {};

      console.log("Snake & Ladder Engine Booted with players:", players);

      // Clean up previous event listener to prevent leakage
      if (this.resizeHandler) {
        window.removeEventListener('resize', this.resizeHandler);
      }

      // Initialize all player positions to Cell 1
      this.players.forEach(p => {
        this.playerPositions[p.id] = 1;
      });

      // Render 10x10 Grid Cells
      this.renderBoardGrid();
      
      // Draw Board Vectors (Canvas layered overlay)
      this.drawSnakesAndLadders();

      // Bind dynamic resize handler
      this.resizeHandler = () => {
        this.drawSnakesAndLadders();
      };
      window.addEventListener('resize', this.resizeHandler);

      // Synchronize side status panels
      this.syncSidePanels();

      // Enable Roll Controls
      const rollBtn = document.getElementById('sl-dice-roll-btn');
      if (rollBtn) {
        rollBtn.disabled = false;
        const newRollBtn = rollBtn.cloneNode(true);
        rollBtn.parentNode.replaceChild(newRollBtn, rollBtn);
        
        newRollBtn.addEventListener('click', () => {
          this.handleDiceRoll();
        });
      }

      // Initial placement
      this.renderTokenPositions();
    },

    renderBoardGrid: function () {
      const wrapper = document.getElementById('snake-ladder-board-wrapper');
      if (!wrapper) return;
      
      wrapper.innerHTML = '';
      
      const grid = document.createElement('div');
      grid.className = 'snake-ladder-grid';
      
      // Generate boustrophedon cell numbering (alternate direction every row)
      for (let r = 10; r >= 1; r--) {
        const isEvenRow = (r % 2 === 0);
        
        for (let c = 1; c <= 10; c++) {
          let cellNum;
          if (isEvenRow) {
            cellNum = (r * 10) - (c - 1);
          } else {
            cellNum = ((r - 1) * 10) + c;
          }

          const cell = document.createElement('div');
          cell.className = `sl-cell ${(cellNum % 2 === 0) ? 'sl-cell-even' : 'sl-cell-odd'}`;
          cell.id = `sl-cell-${cellNum}`;
          
          if (cellNum === 1) {
            cell.style.background = 'hsla(150, 75%, 45%, 0.15)';
          } else if (cellNum === 100) {
            cell.style.background = 'hsla(42, 95%, 50%, 0.2)';
          }

          cell.innerHTML = `
            <span class="sl-cell-number">${cellNum === 1 ? 'START (1)' : cellNum === 100 ? '🏆 100' : cellNum}</span>
            <div class="token-slot-container"></div>
          `;
          
          grid.appendChild(cell);
        }
      }

      const canvas = document.createElement('canvas');
      canvas.className = 'sl-vector-canvas';
      grid.appendChild(canvas);
      
      wrapper.appendChild(grid);
    },

    /* ==========================================================================
       Responsive HTML5 Canvas Vector Engine
       ========================================================================== */
    drawSnakesAndLadders: function () {
      const canvas = document.querySelector('.sl-vector-canvas');
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      const container = canvas.parentNode;
      
      // Prevent blurry drawings by mapping resolution to actual viewport dimensions
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
      
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const cellWidth = canvas.width / 10;
      const cellHeight = canvas.height / 10;

      // Helper to compute mathematical center coordinate of a given square
      const getCellCenter = (num) => {
        const r = Math.floor((num - 1) / 10); // Row index (0-9)
        const isOddRow = (r % 2 !== 0);
        let c;
        if (isOddRow) {
          c = 9 - ((num - 1) % 10);
        } else {
          c = (num - 1) % 10;
        }

        return {
          x: (c + 0.5) * cellWidth,
          y: (9 - r + 0.5) * cellHeight
        };
      };

      // 1. Draw Gold Ladders
      ctx.shadowBlur = 4;
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      
      for (let start in LADDERS) {
        const end = LADDERS[start];
        const bottom = getCellCenter(parseInt(start, 10));
        const top = getCellCenter(end);

        // Vector calculations to offset parallel rails
        const dx = top.x - bottom.x;
        const dy = top.y - bottom.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        const px = (-dy / len) * 7;
        const py = (dx / len) * 7;

        // Draw Gold Rails
        ctx.strokeStyle = 'hsl(42, 95%, 50%)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bottom.x + px, bottom.y + py);
        ctx.lineTo(top.x + px, top.y + py);
        ctx.moveTo(bottom.x - px, bottom.y - py);
        ctx.lineTo(top.x - px, top.y - py);
        ctx.stroke();

        // Draw Horizontal Rungs
        ctx.strokeStyle = 'hsl(42, 75%, 40%)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const rungsCount = Math.floor(len / 22);
        for (let i = 1; i < rungsCount; i++) {
          const t = i / rungsCount;
          const rx = bottom.x + t * dx;
          const ry = bottom.y + t * dy;
          ctx.moveTo(rx + px, ry + py);
          ctx.lineTo(rx - px, ry - py);
        }
        ctx.stroke();
      }

      // 2. Draw slithering Ruby/Coral Snakes
      ctx.shadowBlur = 6;
      ctx.shadowColor = 'rgba(0,0,0,0.4)';

      for (let start in SNAKES) {
        const end = SNAKES[start];
        const head = getCellCenter(parseInt(start, 10));
        const tail = getCellCenter(end);

        // Standard slither curve using Bezier vectors
        const midX = (head.x + tail.x) / 2;
        const midY = (head.y + tail.y) / 2;
        const cp1x = midX + (head.y - tail.y) * 0.22;
        const cp1y = midY - (head.x - tail.x) * 0.22;
        const cp2x = midX - (head.y - tail.y) * 0.22;
        const cp2y = midY + (head.x - tail.x) * 0.22;

        // Snake Body Outline Gradient
        const grad = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
        grad.addColorStop(0, 'hsl(350, 85%, 55%)');  // Glowing Ruby
        grad.addColorStop(1, 'hsl(20, 95%, 45%)');   // Neon Orange

        ctx.strokeStyle = grad;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        
        ctx.beginPath();
        ctx.moveTo(head.x, head.y);
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, tail.x, tail.y);
        ctx.stroke();

        // Draw Snake Head (glowing eyes details)
        ctx.fillStyle = 'hsl(350, 90%, 50%)';
        ctx.beginPath();
        ctx.arc(head.x, head.y, 8, 0, Math.PI * 2);
        ctx.fill();

        // Little toxic yellow glowing eyes
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(head.x - 3, head.y - 2, 1.5, 0, Math.PI * 2);
        ctx.arc(head.x + 3, head.y - 2, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.shadowBlur = 0; // Reset shadows
    },

    /* ==========================================================================
       Token Renderer Coordinator
       ========================================================================== */
    renderTokenPositions: function () {
      // Clear previously appended tokens
      document.querySelectorAll('.sl-cell .token-slot-container').forEach(cont => {
        cont.innerHTML = '';
      });

      // Place players
      this.players.forEach(p => {
        const cellId = this.playerPositions[p.id];
        const cell = document.getElementById(`sl-cell-${cellId}`);
        
        if (cell) {
          const container = cell.querySelector('.token-slot-container');
          if (container) {
            const token = document.createElement('div');
            token.className = 'game-token';
            if (this.isMoving && this.players[this.currentPlayerIdx].id === p.id) {
              token.classList.add('moving');
            }
            token.style.backgroundColor = p.color;
            token.setAttribute('data-player-id', p.id);
            token.setAttribute('title', p.name);
            container.appendChild(token);
          }
        }
      });
    },

    /* ==========================================================================
       Responsive Dice Roll & Animations Loop
       ========================================================================== */
    handleDiceRoll: function () {
      const dice = document.getElementById('sl-dice-element');
      const rollBtn = document.getElementById('sl-dice-roll-btn');
      
      if (!dice || rollBtn.disabled || this.isMoving) return;

      this.isMoving = true;
      rollBtn.disabled = true;

      // Play dice shake synthesis
      window.GameHub.playSound('roll');
      dice.classList.add('rolling');

      setTimeout(() => {
        dice.classList.remove('rolling');
        const rollVal = Math.floor(Math.random() * 6) + 1;
        dice.querySelector('.face').textContent = rollVal;

        const activePlayer = this.players[this.currentPlayerIdx];
        const turnText = document.querySelector('#sl-turn-indicator .turn-text');
        
        if (turnText) {
          turnText.textContent = `${activePlayer.name} rolled a ${rollVal}!`;
        }

        // Start step-by-step hopping sequence
        this.animateHops(activePlayer, rollVal);

      }, 800);
    },

    animateHops: function (player, rollVal) {
      const currentPos = this.playerPositions[player.id];
      const targetPos = currentPos + rollVal;

      // Exact-100 rule check
      if (targetPos > 100) {
        const turnText = document.querySelector('#sl-turn-indicator .turn-text');
        if (turnText) {
          turnText.textContent = `Roll too high! ${player.name} needs exact ${100 - currentPos} to finish.`;
        }

        // Delay and swap turns
        setTimeout(() => {
          this.endTurn();
        }, 1500);
        return;
      }

      let step = currentPos;
      
      const hopRecursive = () => {
        if (step < targetPos) {
          step++;
          this.playerPositions[player.id] = step;
          this.renderTokenPositions();
          
          // Play hopping synth sounds
          window.GameHub.playSound('move');

          setTimeout(hopRecursive, 200); // 200ms jump speed
        } else {
          // Completed step moves! Let's check for snakes and ladders landing triggers
          setTimeout(() => {
            this.evaluateLanding(player, targetPos);
          }, 250);
        }
      };

      hopRecursive();
    },

    evaluateLanding: function (player, position) {
      const turnText = document.querySelector('#sl-turn-indicator .turn-text');

      // 1. Ladder Ascent
      if (LADDERS[position]) {
        const top = LADDERS[position];
        if (turnText) {
          turnText.innerHTML = `🌟 Ladder! Climbing from <strong>${position}</strong> to <strong>${top}</strong>!`;
        }
        
        window.GameHub.playSound('win'); // Ascent chime
        this.playerPositions[player.id] = top;
        this.renderTokenPositions();

        setTimeout(() => {
          this.checkWinOrTransition(player, top);
        }, 1200);
      }
      
      // 2. Snake Descent
      else if (SNAKES[position]) {
        const tail = SNAKES[position];
        if (turnText) {
          turnText.innerHTML = `🐍 Bitten! Sliding from <strong>${position}</strong> down to <strong>${tail}</strong>!`;
        }

        window.GameHub.playSound('snake'); // Decrescendo desc sound
        this.playerPositions[player.id] = tail;
        this.renderTokenPositions();

        setTimeout(() => {
          this.checkWinOrTransition(player, tail);
        }, 1200);
      }
      
      // 3. Normal Square
      else {
        this.checkWinOrTransition(player, position);
      }
    },

    checkWinOrTransition: function (player, finalPos) {
      if (finalPos === 100) {
        // Log Victory!
        window.GameHub.registerWin(player.name);
        this.isMoving = false;
        
        // Disable resize listeners
        if (this.resizeHandler) {
          window.removeEventListener('resize', this.resizeHandler);
          this.resizeHandler = null;
        }
      } else {
        this.endTurn();
      }
    },

    endTurn: function () {
      // Transition turn
      this.currentPlayerIdx = (this.currentPlayerIdx + 1) % this.players.length;
      this.syncSidePanels();
      
      this.isMoving = false;
      
      // Enable Roll button
      const rollBtn = document.getElementById('sl-dice-roll-btn');
      if (rollBtn) rollBtn.disabled = false;
    },

    syncSidePanels: function () {
      const listContainer = document.getElementById('sl-players-list');
      const turnDot = document.querySelector('#sl-turn-indicator .turn-dot');
      const turnText = document.querySelector('#sl-turn-indicator .turn-text');
      
      if (!listContainer) return;
      
      listContainer.innerHTML = '';
      
      this.players.forEach((p, idx) => {
        const isActive = (idx === this.currentPlayerIdx);
        const currentCell = this.playerPositions[p.id] || 1;
        const row = document.createElement('div');
        row.className = `turn-player-row ${isActive ? 'active' : ''}`;
        
        row.innerHTML = `
          <div class="player-identity">
            <span style="font-size:18px; margin-right:4px;">${p.avatar}</span>
            <div class="player-color-chip" style="background-color: ${p.color};"></div>
            <span class="player-name-lbl">${p.name} (Cell ${currentCell})</span>
          </div>
          <span class="player-status-badge ${isActive ? 'active-indicator' : 'waiting-indicator'}">
            ${isActive ? 'Active' : 'Wait'}
          </span>
        `;
        listContainer.appendChild(row);
        
        if (isActive) {
          if (turnDot) turnDot.style.backgroundColor = p.color;
          if (turnText) {
            turnText.textContent = this.isMoving ? "Advancing..." : `Turn: ${p.name}`;
          }
        }
      });
    }
  };

})();
