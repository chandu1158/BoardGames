/* ==========================================================================
   ArcadeHub - Fully Playable Tic Tac Toe Game Engine
   ========================================================================== */

(function () {
  'use strict';

  // Winning indices mapping
  const WINNING_COMBOS = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
    [0, 4, 8], [2, 4, 6]             // Diagonals
  ];

  window.TicTacToeGame = {
    players: [],
    currentPlayerIdx: 0,
    board: Array(9).fill(null),
    isGameOver: false,
    
    // Mini Session Scoreboard (kept during active panel viewing)
    scores: {
      p1: 0,
      p2: 0,
      draws: 0
    },

    init: function (players) {
      // Tic Tac Toe is strictly a 2 player game
      this.players = players;
      this.currentPlayerIdx = 0;
      this.isGameOver = false;
      this.board.fill(null);

      console.log("Tic Tac Toe initialized with matchup:", players[0].name, "vs", players[1].name);

      // 1. Sync labels in mini scoreboard
      const p1Label = document.getElementById('ttt-p1-label');
      const p2Label = document.getElementById('ttt-p2-label');
      if (p1Label) p1Label.textContent = players[0].name;
      if (p2Label) p2Label.textContent = players[1].name;

      // Update scoreboard views
      this.updateScoreboardUI();

      // 2. Clear Board DOM
      const cells = document.querySelectorAll('.tictactoe-cell');
      cells.forEach(cell => {
        cell.innerHTML = '';
        cell.className = 'tictactoe-cell'; // Remove .winning class
        
        // Clone cells to purge existing listener garbage
        const newCell = cell.cloneNode(true);
        cell.parentNode.replaceChild(newCell, cell);

        newCell.addEventListener('click', () => {
          const idx = parseInt(newCell.getAttribute('data-index'), 10);
          this.handleCellClick(newCell, idx);
        });
      });

      // 3. Sync player turn sidebars
      this.syncSidePanels();
    },

    handleCellClick: function (cellElement, index) {
      if (this.isGameOver || this.board[index] !== null) return;

      const activePlayer = this.players[this.currentPlayerIdx];
      const symbol = this.currentPlayerIdx === 0 ? 'X' : 'O';

      // Record move
      this.board[index] = symbol;
      
      // Render Symbol (Crisp SVG)
      cellElement.appendChild(createSymbolSVG(symbol));
      window.GameHub.playSound('move');

      // Check Win state
      const winningCombo = this.checkWin();
      if (winningCombo) {
        this.handleVictory(winningCombo, activePlayer);
        return;
      }

      // Check Draw state
      if (this.checkDraw()) {
        this.handleDraw();
        return;
      }

      // Transition turns
      this.currentPlayerIdx = 1 - this.currentPlayerIdx; // Swap 0 and 1
      this.syncSidePanels();
    },

    checkWin: function () {
      for (let combo of WINNING_COMBOS) {
        const [a, b, c] = combo;
        if (this.board[a] && this.board[a] === this.board[b] && this.board[a] === this.board[c]) {
          return combo;
        }
      }
      return null;
    },

    checkDraw: function () {
      return this.board.every(cell => cell !== null);
    },

    handleVictory: function (winningCombo, winner) {
      this.isGameOver = true;
      
      // Increment session metrics
      if (this.currentPlayerIdx === 0) this.scores.p1++;
      else this.scores.p2++;
      this.updateScoreboardUI();

      // Highlight winning squares in DOM
      winningCombo.forEach(idx => {
        const cell = document.querySelector(`.tictactoe-cell[data-index="${idx}"]`);
        if (cell) cell.classList.add('winning');
      });

      // Update subheader turn panel
      const turnText = document.querySelector('#ttt-turn-indicator .turn-text');
      if (turnText) {
        turnText.innerHTML = `🎉 Winner: <strong>${winner.name}</strong>!`;
      }

      // Register win in LocalStorage database
      setTimeout(() => {
        window.GameHub.registerWin(winner.name);
      }, 1000);
    },

    handleDraw: function () {
      this.isGameOver = true;
      this.scores.draws++;
      this.updateScoreboardUI();

      const turnText = document.querySelector('#ttt-turn-indicator .turn-text');
      if (turnText) {
        turnText.textContent = "Spectacular Draw!";
      }

      setTimeout(() => {
        window.GameHub.registerWin(null); // Register Draw
      }, 1000);
    },

    updateScoreboardUI: function () {
      const p1Val = document.getElementById('ttt-p1-score');
      const p2Val = document.getElementById('ttt-p2-score');
      const drawVal = document.getElementById('ttt-draw-score');

      if (p1Val) p1Val.textContent = this.scores.p1;
      if (p2Val) p2Val.textContent = this.scores.p2;
      if (drawVal) drawVal.textContent = this.scores.draws;
    },

    syncSidePanels: function () {
      const listContainer = document.getElementById('ttt-players-list');
      const turnDot = document.querySelector('#ttt-turn-indicator .turn-dot');
      const turnText = document.querySelector('#ttt-turn-indicator .turn-text');
      
      if (!listContainer) return;
      
      listContainer.innerHTML = '';
      
      this.players.forEach((p, idx) => {
        const isActive = (idx === this.currentPlayerIdx);
        const row = document.createElement('div');
        row.className = `turn-player-row ${isActive ? 'active' : ''}`;
        
        row.innerHTML = `
          <div class="player-identity">
            <span style="font-size:18px; margin-right:4px;">${p.avatar}</span>
            <div class="player-color-chip" style="background-color: ${p.color};"></div>
            <span class="player-name-lbl">${p.name} (${idx === 0 ? 'X' : 'O'})</span>
          </div>
          <span class="player-status-badge ${isActive ? 'active-indicator' : 'waiting-indicator'}">
            ${isActive ? 'Active' : 'Wait'}
          </span>
        `;
        listContainer.appendChild(row);
        
        if (isActive) {
          if (turnDot) turnDot.style.backgroundColor = p.color;
          if (turnText) turnText.textContent = `Turn: ${p.name}`;
        }
      });
    }
  };

  /* ==========================================================================
     Helper Symbol Generator (Inline Vectors)
     ========================================================================== */
  function createSymbolSVG(type) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "3.5");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    
    if (type === 'X') {
      svg.setAttribute("class", "ttt-symbol symbol-x");
      
      const line1 = document.createElementNS(ns, "line");
      line1.setAttribute("x1", "18");
      line1.setAttribute("y1", "6");
      line1.setAttribute("x2", "6");
      line1.setAttribute("y2", "18");
      
      const line2 = document.createElementNS(ns, "line");
      line2.setAttribute("x1", "6");
      line2.setAttribute("y1", "6");
      line2.setAttribute("x2", "18");
      line2.setAttribute("y2", "18");

      svg.appendChild(line1);
      svg.appendChild(line2);
    } else {
      svg.setAttribute("class", "ttt-symbol symbol-o");
      
      const circle = document.createElementNS(ns, "circle");
      circle.setAttribute("cx", "12");
      circle.setAttribute("cy", "12");
      circle.setAttribute("r", "7");

      svg.appendChild(circle);
    }

    return svg;
  }

})();
