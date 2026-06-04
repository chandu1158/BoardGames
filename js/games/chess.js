/* ==========================================================================
   ArcadeHub - Complete Chess Engine (Phase 5)
   Full legal move validation, clocks, move log, captured pieces, AI bots
   ========================================================================== */

(function () {
  'use strict';

  // ── Piece Constants ────────────────────────────────────────────────────
  const INITIAL_ROW = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];

  const PIECE_UNICODE = {
    W: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
    B: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' }
  };

  const PIECE_VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

  const COL_LETTERS = 'abcdefgh';

  // ── Helper: coordinate ↔ algebraic ─────────────────────────────────────
  function toAlgebraic(r, c) { return COL_LETTERS[c] + (r + 1); }

  // ── Main Chess Game Object ─────────────────────────────────────────────
  window.ChessGame = {
    players: [],
    currentPlayerIdx: 0,       // 0 = White, 1 = Black
    board: null,               // 8x8 array: null | { type, color }
    selectedSquare: null,       // { r, c } or null
    legalMovesCache: [],        // [{r,c}] for selected piece
    moveHistory: [],            // [{from, to, piece, captured, notation}]
    capturedWhite: [],          // pieces captured FROM white
    capturedBlack: [],          // pieces captured FROM black
    gameOver: false,
    moveNumber: 1,

    // Castling rights
    castling: { W: { king: true, queen: true }, B: { king: true, queen: true } },
    // En passant target square (null or {r, c})
    enPassant: null,

    // Clock state
    clockIntervalId: null,
    timeWhite: 300,            // 5 minutes in seconds
    timeBlack: 300,

    // ────────────────────────────────────────────────────────────────────
    //  INITIALIZATION
    // ────────────────────────────────────────────────────────────────────
    init: function (players) {
      this.players = players;
      this.currentPlayerIdx = 0;
      this.selectedSquare = null;
      this.legalMovesCache = [];
      this.moveHistory = [];
      this.capturedWhite = [];
      this.capturedBlack = [];
      this.gameOver = false;
      this.moveNumber = 1;
      this.castling = { W: { king: true, queen: true }, B: { king: true, queen: true } };
      this.enPassant = null;

      // Reset clocks
      this.timeWhite = 300;
      this.timeBlack = 300;
      if (this.clockIntervalId) clearInterval(this.clockIntervalId);
      this.clockIntervalId = null;

      console.log('Chess Engine initialized:', players[0].name, '(White) vs', players[1].name, '(Black)');

      this.setupBoard();
      this.renderBoard();
      this.syncSidePanels();
      this.updateTimerDisplay();
      this.clearMovesLog();
      this.clearCapturedDisplay();
      this.startClock();

      // If White is a bot, trigger its move
      if (this.players[0].isBot) {
        setTimeout(() => this.triggerBotMove(), 600);
      }
    },

    // ────────────────────────────────────────────────────────────────────
    //  BOARD SETUP
    // ────────────────────────────────────────────────────────────────────
    setupBoard: function () {
      this.board = Array.from({ length: 8 }, () => Array(8).fill(null));

      // White pieces on rows 0-1
      for (let c = 0; c < 8; c++) {
        this.board[0][c] = { type: INITIAL_ROW[c], color: 'W' };
        this.board[1][c] = { type: 'P', color: 'W' };
      }
      // Black pieces on rows 6-7
      for (let c = 0; c < 8; c++) {
        this.board[6][c] = { type: 'P', color: 'B' };
        this.board[7][c] = { type: INITIAL_ROW[c], color: 'B' };
      }
    },

    // ────────────────────────────────────────────────────────────────────
    //  BOARD RENDERING
    // ────────────────────────────────────────────────────────────────────
    renderBoard: function () {
      const wrapper = document.getElementById('chess-board-wrapper');
      if (!wrapper) return;
      wrapper.innerHTML = '';

      const grid = document.createElement('div');
      grid.className = 'chessboard-grid';

      // Rank/file labels
      const fileLabels = document.createElement('div');
      fileLabels.className = 'chess-file-labels';
      for (let c = 0; c < 8; c++) {
        const lbl = document.createElement('span');
        lbl.textContent = COL_LETTERS[c];
        fileLabels.appendChild(lbl);
      }

      // Render from row 7 (top) down to row 0 (bottom) → White perspective
      for (let r = 7; r >= 0; r--) {
        for (let c = 0; c < 8; c++) {
          const sq = document.createElement('div');
          const isLight = (r + c) % 2 !== 0;
          sq.className = 'chess-square ' + (isLight ? 'light-square' : 'dark-square');
          sq.id = 'chess-sq-' + r + '-' + c;
          sq.dataset.row = r;
          sq.dataset.col = c;

          // Check highlights
          if (this.selectedSquare && this.selectedSquare.r === r && this.selectedSquare.c === c) {
            sq.classList.add('selected-piece');
          }

          // Legal move dot / capture ring
          const isLegal = this.legalMovesCache.some(m => m.r === r && m.c === c);
          if (isLegal) {
            const occupant = this.board[r][c];
            if (occupant) {
              sq.classList.add('legal-capture');
            } else {
              const dot = document.createElement('div');
              dot.className = 'chess-legal-dot';
              sq.appendChild(dot);
            }
          }

          // Last move highlight
          if (this.moveHistory.length > 0) {
            const last = this.moveHistory[this.moveHistory.length - 1];
            if ((last.from.r === r && last.from.c === c) || (last.to.r === r && last.to.c === c)) {
              sq.classList.add('last-move');
            }
          }

          // Piece
          const piece = this.board[r][c];
          if (piece) {
            const el = document.createElement('div');
            el.className = 'chess-piece ' + (piece.color === 'W' ? 'white-piece' : 'black-piece');
            el.textContent = PIECE_UNICODE[piece.color][piece.type];

            // Check indicator on king
            if (piece.type === 'K') {
              const kingColor = piece.color;
              if (this.isKingInCheck(kingColor)) {
                sq.classList.add('king-in-check');
              }
            }

            sq.appendChild(el);
          }

          sq.addEventListener('click', () => this.handleSquareClick(r, c));
          grid.appendChild(sq);
        }
      }

      wrapper.appendChild(grid);
      wrapper.appendChild(fileLabels);
    },

    // ────────────────────────────────────────────────────────────────────
    //  CLICK HANDLER
    // ────────────────────────────────────────────────────────────────────
    handleSquareClick: function (row, col) {
      if (this.gameOver) return;

      const activeColor = this.currentPlayerIdx === 0 ? 'W' : 'B';
      const activePlayer = this.players[this.currentPlayerIdx];

      // Block clicks during bot turn
      if (activePlayer.isBot) return;

      const piece = this.board[row][col];

      // ── If clicking on a legal move target ──
      if (this.selectedSquare) {
        const isLegal = this.legalMovesCache.some(m => m.r === row && m.c === col);
        if (isLegal) {
          this.executeMove(this.selectedSquare.r, this.selectedSquare.c, row, col);
          return;
        }
      }

      // ── Select own piece ──
      if (piece && piece.color === activeColor) {
        this.selectedSquare = { r: row, c: col };
        this.legalMovesCache = this.getLegalMoves(row, col);
        window.GameHub.playSound('click');
        this.renderBoard();
        return;
      }

      // ── Deselect ──
      this.selectedSquare = null;
      this.legalMovesCache = [];
      this.renderBoard();
    },

    // ────────────────────────────────────────────────────────────────────
    //  MOVE EXECUTION
    // ────────────────────────────────────────────────────────────────────
    executeMove: function (fromR, fromC, toR, toC) {
      const piece = this.board[fromR][fromC];
      if (!piece) return;

      const captured = this.board[toR][toC];
      let notation = '';
      let specialFlag = '';

      // ── En Passant capture ──
      let enPassantCapture = null;
      if (piece.type === 'P' && this.enPassant && toR === this.enPassant.r && toC === this.enPassant.c) {
        const capturedPawnR = piece.color === 'W' ? toR - 1 : toR + 1;
        enPassantCapture = this.board[capturedPawnR][toC];
        this.board[capturedPawnR][toC] = null;
        specialFlag = 'ep';
      }

      // ── Castling ──
      if (piece.type === 'K' && Math.abs(toC - fromC) === 2) {
        // Kingside
        if (toC > fromC) {
          this.board[fromR][5] = this.board[fromR][7];
          this.board[fromR][7] = null;
          specialFlag = 'O-O';
        } else {
          // Queenside
          this.board[fromR][3] = this.board[fromR][0];
          this.board[fromR][0] = null;
          specialFlag = 'O-O-O';
        }
      }

      // Track captured piece
      const actualCaptured = captured || enPassantCapture;
      if (actualCaptured) {
        if (actualCaptured.color === 'W') {
          this.capturedWhite.push(actualCaptured);
        } else {
          this.capturedBlack.push(actualCaptured);
        }
      }

      // Move piece
      this.board[toR][toC] = piece;
      this.board[fromR][fromC] = null;

      // ── Pawn promotion (auto-queen) ──
      if (piece.type === 'P' && (toR === 7 || toR === 0)) {
        this.board[toR][toC] = { type: 'Q', color: piece.color };
        specialFlag = '=Q';
      }

      // ── Update castling rights ──
      if (piece.type === 'K') {
        this.castling[piece.color].king = false;
        this.castling[piece.color].queen = false;
      }
      if (piece.type === 'R') {
        if (fromC === 0) this.castling[piece.color].queen = false;
        if (fromC === 7) this.castling[piece.color].king = false;
      }
      // If a rook is captured in its original position
      if (captured && captured.type === 'R') {
        if (toC === 0) this.castling[captured.color].queen = false;
        if (toC === 7) this.castling[captured.color].king = false;
      }

      // ── Update en passant state ──
      if (piece.type === 'P' && Math.abs(toR - fromR) === 2) {
        this.enPassant = { r: (fromR + toR) / 2, c: fromC };
      } else {
        this.enPassant = null;
      }

      // ── Build notation ──
      if (specialFlag === 'O-O') {
        notation = 'O-O';
      } else if (specialFlag === 'O-O-O') {
        notation = 'O-O-O';
      } else {
        const pieceLetter = piece.type === 'P' ? '' : piece.type;
        const captureX = actualCaptured ? 'x' : '';
        const fromFile = piece.type === 'P' && actualCaptured ? COL_LETTERS[fromC] : '';
        notation = fromFile + pieceLetter + captureX + toAlgebraic(toR, toC);
        if (specialFlag === '=Q') notation += '=Q';
        if (specialFlag === 'ep') notation += ' e.p.';
      }

      // Check / checkmate indicator
      const opponentColor = piece.color === 'W' ? 'B' : 'W';
      if (this.isKingInCheck(opponentColor)) {
        if (this.isCheckmate(opponentColor)) {
          notation += '#';
        } else {
          notation += '+';
        }
      }

      // Log the move
      const moveEntry = {
        from: { r: fromR, c: fromC },
        to: { r: toR, c: toC },
        piece: piece,
        captured: actualCaptured,
        notation: notation,
        moveNumber: this.moveNumber
      };
      this.moveHistory.push(moveEntry);

      // Play sound
      if (actualCaptured) {
        window.GameHub.playSound('capture');
      } else {
        window.GameHub.playSound('move');
      }

      // Clear selection
      this.selectedSquare = null;
      this.legalMovesCache = [];

      // ── Victory check: King captured ──
      if (actualCaptured && actualCaptured.type === 'K') {
        this.gameOver = true;
        this.stopClock();
        this.renderBoard();
        this.updateMovesLog(moveEntry);
        this.updateCapturedDisplay();
        this.syncSidePanels();
        const winnerName = this.players[this.currentPlayerIdx].name;
        setTimeout(() => window.GameHub.registerWin(winnerName), 400);
        return;
      }

      // ── Checkmate check ──
      if (this.isCheckmate(opponentColor)) {
        this.gameOver = true;
        this.stopClock();
        this.renderBoard();
        this.updateMovesLog(moveEntry);
        this.updateCapturedDisplay();
        this.syncSidePanels();
        const winnerName = this.players[this.currentPlayerIdx].name;
        setTimeout(() => window.GameHub.registerWin(winnerName), 400);
        return;
      }

      // ── Stalemate check ──
      if (this.isStalemate(opponentColor)) {
        this.gameOver = true;
        this.stopClock();
        this.renderBoard();
        this.updateMovesLog(moveEntry);
        this.updateCapturedDisplay();
        this.syncSidePanels();
        setTimeout(() => window.GameHub.registerWin(null), 400); // Draw
        return;
      }

      // Swap turn
      if (piece.color === 'B') this.moveNumber++;
      this.currentPlayerIdx = 1 - this.currentPlayerIdx;

      // Render
      this.renderBoard();
      this.updateMovesLog(moveEntry);
      this.updateCapturedDisplay();
      this.syncSidePanels();

      // If next player is a bot, trigger move
      if (this.players[this.currentPlayerIdx].isBot && !this.gameOver) {
        setTimeout(() => this.triggerBotMove(), 500);
      }
    },

    // ────────────────────────────────────────────────────────────────────
    //  MOVE GENERATION — RAW (ignoring check)
    // ────────────────────────────────────────────────────────────────────
    getRawMoves: function (r, c, boardState) {
      const brd = boardState || this.board;
      const piece = brd[r][c];
      if (!piece) return [];
      const moves = [];
      const color = piece.color;
      const enemy = color === 'W' ? 'B' : 'W';

      switch (piece.type) {
        case 'P': {
          const dir = color === 'W' ? 1 : -1;
          const startRow = color === 'W' ? 1 : 6;
          // Forward 1
          if (r + dir >= 0 && r + dir < 8 && !brd[r + dir][c]) {
            moves.push({ r: r + dir, c: c });
            // Forward 2 from start
            if (r === startRow && !brd[r + dir * 2][c]) {
              moves.push({ r: r + dir * 2, c: c });
            }
          }
          // Diagonal captures
          for (const dc of [-1, 1]) {
            const nr = r + dir, nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              if (brd[nr][nc] && brd[nr][nc].color === enemy) {
                moves.push({ r: nr, c: nc });
              }
              // En passant
              if (this.enPassant && nr === this.enPassant.r && nc === this.enPassant.c) {
                moves.push({ r: nr, c: nc });
              }
            }
          }
          break;
        }
        case 'N': {
          const jumps = [[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]];
          for (const [dr, dc] of jumps) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              if (!brd[nr][nc] || brd[nr][nc].color === enemy) {
                moves.push({ r: nr, c: nc });
              }
            }
          }
          break;
        }
        case 'B': {
          this._addSlidingMoves(r, c, [[1,1],[1,-1],[-1,1],[-1,-1]], brd, moves, enemy);
          break;
        }
        case 'R': {
          this._addSlidingMoves(r, c, [[1,0],[-1,0],[0,1],[0,-1]], brd, moves, enemy);
          break;
        }
        case 'Q': {
          this._addSlidingMoves(r, c, [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]], brd, moves, enemy);
          break;
        }
        case 'K': {
          const steps = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
          for (const [dr, dc] of steps) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              if (!brd[nr][nc] || brd[nr][nc].color === enemy) {
                moves.push({ r: nr, c: nc });
              }
            }
          }
          // Castling
          if (boardState === undefined || boardState === this.board) {
            this._addCastlingMoves(r, c, color, moves);
          }
          break;
        }
      }
      return moves;
    },

    _addSlidingMoves: function (r, c, directions, brd, moves, enemy) {
      for (const [dr, dc] of directions) {
        let nr = r + dr, nc = c + dc;
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          if (!brd[nr][nc]) {
            moves.push({ r: nr, c: nc });
          } else {
            if (brd[nr][nc].color === enemy) moves.push({ r: nr, c: nc });
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    },

    _addCastlingMoves: function (r, c, color, moves) {
      const rights = this.castling[color];
      const baseRow = color === 'W' ? 0 : 7;
      if (r !== baseRow || c !== 4) return;
      if (this.isKingInCheck(color)) return;

      // Kingside: king on e1/e8, rook on h1/h8
      if (rights.king) {
        const rook = this.board[baseRow][7];
        if (rook && rook.type === 'R' && rook.color === color) {
          if (!this.board[baseRow][5] && !this.board[baseRow][6]) {
            if (!this.isSquareAttacked(baseRow, 5, color) && !this.isSquareAttacked(baseRow, 6, color)) {
              moves.push({ r: baseRow, c: 6 });
            }
          }
        }
      }
      // Queenside
      if (rights.queen) {
        const rook = this.board[baseRow][0];
        if (rook && rook.type === 'R' && rook.color === color) {
          if (!this.board[baseRow][1] && !this.board[baseRow][2] && !this.board[baseRow][3]) {
            if (!this.isSquareAttacked(baseRow, 2, color) && !this.isSquareAttacked(baseRow, 3, color)) {
              moves.push({ r: baseRow, c: 2 });
            }
          }
        }
      }
    },

    // ────────────────────────────────────────────────────────────────────
    //  LEGAL MOVES (filters out moves that leave own king in check)
    // ────────────────────────────────────────────────────────────────────
    getLegalMoves: function (r, c) {
      const piece = this.board[r][c];
      if (!piece) return [];
      const raw = this.getRawMoves(r, c);
      const legal = [];

      for (const move of raw) {
        // Simulate move
        const savedTo = this.board[move.r][move.c];
        const savedFrom = this.board[r][c];
        let savedEpPawn = null;

        // En passant simulation
        if (piece.type === 'P' && this.enPassant && move.r === this.enPassant.r && move.c === this.enPassant.c) {
          const epPawnR = piece.color === 'W' ? move.r - 1 : move.r + 1;
          savedEpPawn = { r: epPawnR, c: move.c, piece: this.board[epPawnR][move.c] };
          this.board[epPawnR][move.c] = null;
        }

        this.board[move.r][move.c] = piece;
        this.board[r][c] = null;

        const stillInCheck = this.isKingInCheck(piece.color);

        // Undo
        this.board[r][c] = savedFrom;
        this.board[move.r][move.c] = savedTo;
        if (savedEpPawn) {
          this.board[savedEpPawn.r][savedEpPawn.c] = savedEpPawn.piece;
        }

        if (!stillInCheck) legal.push(move);
      }
      return legal;
    },

    // ────────────────────────────────────────────────────────────────────
    //  CHECK / CHECKMATE / STALEMATE
    // ────────────────────────────────────────────────────────────────────
    findKing: function (color) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (p && p.type === 'K' && p.color === color) return { r, c };
        }
      }
      return null;
    },

    isSquareAttacked: function (row, col, defenderColor) {
      const attackerColor = defenderColor === 'W' ? 'B' : 'W';
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (p && p.color === attackerColor) {
            // Use raw moves without castling check to avoid infinite recursion
            const rawMoves = this._getRawMovesNoCastle(r, c);
            if (rawMoves.some(m => m.r === row && m.c === col)) return true;
          }
        }
      }
      return false;
    },

    _getRawMovesNoCastle: function (r, c) {
      const piece = this.board[r][c];
      if (!piece) return [];
      const moves = [];
      const enemy = piece.color === 'W' ? 'B' : 'W';

      switch (piece.type) {
        case 'P': {
          const dir = piece.color === 'W' ? 1 : -1;
          // Only diagonal attacks for attack checking
          for (const dc of [-1, 1]) {
            const nr = r + dir, nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              moves.push({ r: nr, c: nc });
            }
          }
          break;
        }
        case 'N': {
          const jumps = [[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]];
          for (const [dr, dc] of jumps) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) moves.push({ r: nr, c: nc });
          }
          break;
        }
        case 'B':
          this._addSlidingMoves(r, c, [[1,1],[1,-1],[-1,1],[-1,-1]], this.board, moves, enemy);
          break;
        case 'R':
          this._addSlidingMoves(r, c, [[1,0],[-1,0],[0,1],[0,-1]], this.board, moves, enemy);
          break;
        case 'Q':
          this._addSlidingMoves(r, c, [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]], this.board, moves, enemy);
          break;
        case 'K': {
          const steps = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
          for (const [dr, dc] of steps) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) moves.push({ r: nr, c: nc });
          }
          break;
        }
      }
      return moves;
    },

    isKingInCheck: function (color) {
      const king = this.findKing(color);
      if (!king) return false;
      return this.isSquareAttacked(king.r, king.c, color);
    },

    isCheckmate: function (color) {
      if (!this.isKingInCheck(color)) return false;
      return !this._hasAnyLegalMove(color);
    },

    isStalemate: function (color) {
      if (this.isKingInCheck(color)) return false;
      return !this._hasAnyLegalMove(color);
    },

    _hasAnyLegalMove: function (color) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (p && p.color === color) {
            const legals = this.getLegalMoves(r, c);
            if (legals.length > 0) return true;
          }
        }
      }
      return false;
    },

    // ────────────────────────────────────────────────────────────────────
    //  CHESS CLOCKS
    // ────────────────────────────────────────────────────────────────────
    startClock: function () {
      if (this.clockIntervalId) clearInterval(this.clockIntervalId);
      this.clockIntervalId = setInterval(() => {
        if (this.gameOver) { this.stopClock(); return; }

        if (this.currentPlayerIdx === 0) {
          this.timeWhite--;
          if (this.timeWhite <= 0) {
            this.timeWhite = 0;
            this.gameOver = true;
            this.stopClock();
            this.updateTimerDisplay();
            window.GameHub.registerWin(this.players[1].name);
            return;
          }
        } else {
          this.timeBlack--;
          if (this.timeBlack <= 0) {
            this.timeBlack = 0;
            this.gameOver = true;
            this.stopClock();
            this.updateTimerDisplay();
            window.GameHub.registerWin(this.players[0].name);
            return;
          }
        }
        this.updateTimerDisplay();
      }, 1000);
    },

    stopClock: function () {
      if (this.clockIntervalId) {
        clearInterval(this.clockIntervalId);
        this.clockIntervalId = null;
      }
    },

    updateTimerDisplay: function () {
      const fmt = (s) => {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
      };
      const wEl = document.getElementById('chess-timer-w');
      const bEl = document.getElementById('chess-timer-b');
      if (wEl) wEl.textContent = fmt(this.timeWhite);
      if (bEl) bEl.textContent = fmt(this.timeBlack);

      // Active highlighting
      const wCard = document.getElementById('chess-timer-w-card');
      const bCard = document.getElementById('chess-timer-b-card');
      if (wCard) wCard.classList.toggle('clock-active', this.currentPlayerIdx === 0 && !this.gameOver);
      if (bCard) bCard.classList.toggle('clock-active', this.currentPlayerIdx === 1 && !this.gameOver);

      // Low time warning
      if (wCard) wCard.classList.toggle('clock-low', this.timeWhite <= 30);
      if (bCard) bCard.classList.toggle('clock-low', this.timeBlack <= 30);
    },

    // ────────────────────────────────────────────────────────────────────
    //  MOVES LOG
    // ────────────────────────────────────────────────────────────────────
    clearMovesLog: function () {
      const el = document.getElementById('chess-moves-list');
      if (el) el.innerHTML = '<div style="font-style: italic; opacity: 0.5;">Game started. Make your opening move!</div>';
    },

    updateMovesLog: function (entry) {
      const el = document.getElementById('chess-moves-list');
      if (!el) return;

      // Clear placeholder
      if (this.moveHistory.length === 1) el.innerHTML = '';

      const moveNum = entry.moveNumber;
      const isWhiteMove = entry.piece.color === 'W';

      if (isWhiteMove) {
        // Create a new row for white's move
        const row = document.createElement('div');
        row.className = 'chess-move-row';
        row.innerHTML = `<span class="move-num">${moveNum}.</span><span class="move-white">${entry.notation}</span><span class="move-black">…</span>`;
        el.appendChild(row);
      } else {
        // Fill in black's move on the last row
        const rows = el.querySelectorAll('.chess-move-row');
        const lastRow = rows[rows.length - 1];
        if (lastRow) {
          const blackSpan = lastRow.querySelector('.move-black');
          if (blackSpan) blackSpan.textContent = entry.notation;
        }
      }

      // Auto-scroll
      el.scrollTop = el.scrollHeight;
    },

    // ────────────────────────────────────────────────────────────────────
    //  CAPTURED PIECES DISPLAY
    // ────────────────────────────────────────────────────────────────────
    clearCapturedDisplay: function () {
      const wBox = document.getElementById('chess-captured-white');
      const bBox = document.getElementById('chess-captured-black');
      if (wBox) wBox.innerHTML = '';
      if (bBox) bBox.innerHTML = '';
    },

    updateCapturedDisplay: function () {
      const wBox = document.getElementById('chess-captured-white');
      const bBox = document.getElementById('chess-captured-black');

      const renderPieces = (box, pieces) => {
        if (!box) return;
        box.innerHTML = '';
        // Sort by value descending
        const sorted = [...pieces].sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type]);
        sorted.forEach(p => {
          const span = document.createElement('span');
          span.className = 'captured-piece-icon';
          span.textContent = PIECE_UNICODE[p.color][p.type];
          span.title = p.type;
          box.appendChild(span);
        });
      };

      renderPieces(wBox, this.capturedWhite);
      renderPieces(bBox, this.capturedBlack);
    },

    // ────────────────────────────────────────────────────────────────────
    //  SIDE PANELS
    // ────────────────────────────────────────────────────────────────────
    syncSidePanels: function () {
      const listContainer = document.getElementById('chess-players-list');
      const turnDot = document.querySelector('#chess-turn-indicator .turn-dot');
      const turnText = document.querySelector('#chess-turn-indicator .turn-text');

      if (!listContainer) return;
      listContainer.innerHTML = '';

      this.players.forEach((p, idx) => {
        const isActive = idx === this.currentPlayerIdx;
        const row = document.createElement('div');
        row.className = 'turn-player-row ' + (isActive ? 'active' : '');

        const sideLabel = idx === 0 ? 'White' : 'Black';
        const botBadge = p.isBot ? ' <span class="bot-badge">🤖 ' + (p.difficulty || 'CPU') + '</span>' : '';

        row.innerHTML = `
          <div class="player-identity">
            <span style="font-size:18px; margin-right:4px;">${p.avatar}</span>
            <div class="player-color-chip" style="background-color: ${p.color};"></div>
            <span class="player-name-lbl">${p.name} (${sideLabel})${botBadge}</span>
          </div>
          <span class="player-status-badge ${isActive ? 'active-indicator' : 'waiting-indicator'}">
            ${isActive ? '⚔️ Active' : '⏳ Wait'}
          </span>
        `;
        listContainer.appendChild(row);

        if (isActive) {
          if (turnDot) turnDot.style.backgroundColor = p.color;
          if (turnText) {
            const checkMsg = this.isKingInCheck(idx === 0 ? 'W' : 'B') ? ' — CHECK!' : '';
            turnText.textContent = 'Turn: ' + p.name + checkMsg;
          }
        }
      });
    },

    // ────────────────────────────────────────────────────────────────────
    //  AI BOT ENGINE
    // ────────────────────────────────────────────────────────────────────
    triggerBotMove: function () {
      if (this.gameOver) return;

      const botPlayer = this.players[this.currentPlayerIdx];
      if (!botPlayer.isBot) return;

      const botColor = this.currentPlayerIdx === 0 ? 'W' : 'B';
      const difficulty = botPlayer.difficulty || 'lower';

      // Gather all legal moves
      const allMoves = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (p && p.color === botColor) {
            const legals = this.getLegalMoves(r, c);
            legals.forEach(m => allMoves.push({ fromR: r, fromC: c, toR: m.r, toC: m.c }));
          }
        }
      }

      if (allMoves.length === 0) return;

      let chosen;

      if (difficulty === 'lower') {
        // Random move
        chosen = allMoves[Math.floor(Math.random() * allMoves.length)];
      } else if (difficulty === 'intermediate') {
        // Prefer captures, then center control, then random
        chosen = this._pickIntermediateMove(allMoves, botColor);
      } else {
        // Minimax with alpha-beta pruning
        chosen = this._pickMinimaxMove(allMoves, botColor, 3);
      }

      if (chosen) {
        this.executeMove(chosen.fromR, chosen.fromC, chosen.toR, chosen.toC);
      }
    },

    _pickIntermediateMove: function (moves, botColor) {
      // Score each move
      const scored = moves.map(m => {
        let score = 0;
        const target = this.board[m.toR][m.toC];
        if (target) score += PIECE_VALUE[target.type] * 10;

        // Center control bonus
        const centerDist = Math.abs(m.toR - 3.5) + Math.abs(m.toC - 3.5);
        score += (7 - centerDist);

        // Check bonus
        const piece = this.board[m.fromR][m.fromC];
        // Simulate to see if it gives check
        const saved = this.board[m.toR][m.toC];
        this.board[m.toR][m.toC] = piece;
        this.board[m.fromR][m.fromC] = null;
        const enemyColor = botColor === 'W' ? 'B' : 'W';
        if (this.isKingInCheck(enemyColor)) score += 5;
        this.board[m.fromR][m.fromC] = piece;
        this.board[m.toR][m.toC] = saved;

        // Random jitter
        score += Math.random() * 2;

        return { move: m, score: score };
      });

      scored.sort((a, b) => b.score - a.score);
      return scored[0].move;
    },

    _pickMinimaxMove: function (moves, botColor, depth) {
      let bestScore = -Infinity;
      let bestMove = moves[0];
      const isMaximizing = true;

      for (const m of moves) {
        // Make move
        const savedTo = this.board[m.toR][m.toC];
        const movingPiece = this.board[m.fromR][m.fromC];
        const savedEnPassant = this.enPassant ? { ...this.enPassant } : null;
        let savedEpPawn = null;

        // En passant capture in simulation
        if (movingPiece.type === 'P' && this.enPassant && m.toR === this.enPassant.r && m.toC === this.enPassant.c) {
          const epR = movingPiece.color === 'W' ? m.toR - 1 : m.toR + 1;
          savedEpPawn = { r: epR, c: m.toC, piece: this.board[epR][m.toC] };
          this.board[epR][m.toC] = null;
        }

        this.board[m.toR][m.toC] = movingPiece;
        this.board[m.fromR][m.fromC] = null;

        // Update en passant
        if (movingPiece.type === 'P' && Math.abs(m.toR - m.fromR) === 2) {
          this.enPassant = { r: (m.fromR + m.toR) / 2, c: m.fromC };
        } else {
          this.enPassant = null;
        }

        const score = this._minimax(depth - 1, -Infinity, Infinity, false, botColor);

        // Undo
        this.board[m.fromR][m.fromC] = movingPiece;
        this.board[m.toR][m.toC] = savedTo;
        this.enPassant = savedEnPassant;
        if (savedEpPawn) this.board[savedEpPawn.r][savedEpPawn.c] = savedEpPawn.piece;

        if (score > bestScore) {
          bestScore = score;
          bestMove = m;
        }
      }

      return bestMove;
    },

    _minimax: function (depth, alpha, beta, isMaximizing, botColor) {
      if (depth === 0) return this._evaluateBoard(botColor);

      const color = isMaximizing ? botColor : (botColor === 'W' ? 'B' : 'W');

      // Collect all moves
      const allMoves = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (p && p.color === color) {
            const legals = this.getLegalMoves(r, c);
            legals.forEach(m => allMoves.push({ fromR: r, fromC: c, toR: m.r, toC: m.c }));
          }
        }
      }

      if (allMoves.length === 0) {
        if (this.isKingInCheck(color)) {
          return isMaximizing ? -9999 : 9999; // Checkmate
        }
        return 0; // Stalemate
      }

      if (isMaximizing) {
        let maxEval = -Infinity;
        for (const m of allMoves) {
          const savedTo = this.board[m.toR][m.toC];
          const piece = this.board[m.fromR][m.fromC];
          const savedEp = this.enPassant ? { ...this.enPassant } : null;

          this.board[m.toR][m.toC] = piece;
          this.board[m.fromR][m.fromC] = null;
          if (piece.type === 'P' && Math.abs(m.toR - m.fromR) === 2) {
            this.enPassant = { r: (m.fromR + m.toR) / 2, c: m.fromC };
          } else {
            this.enPassant = null;
          }

          const evalScore = this._minimax(depth - 1, alpha, beta, false, botColor);

          this.board[m.fromR][m.fromC] = piece;
          this.board[m.toR][m.toC] = savedTo;
          this.enPassant = savedEp;

          maxEval = Math.max(maxEval, evalScore);
          alpha = Math.max(alpha, evalScore);
          if (beta <= alpha) break;
        }
        return maxEval;
      } else {
        let minEval = Infinity;
        for (const m of allMoves) {
          const savedTo = this.board[m.toR][m.toC];
          const piece = this.board[m.fromR][m.fromC];
          const savedEp = this.enPassant ? { ...this.enPassant } : null;

          this.board[m.toR][m.toC] = piece;
          this.board[m.fromR][m.fromC] = null;
          if (piece.type === 'P' && Math.abs(m.toR - m.fromR) === 2) {
            this.enPassant = { r: (m.fromR + m.toR) / 2, c: m.fromC };
          } else {
            this.enPassant = null;
          }

          const evalScore = this._minimax(depth - 1, alpha, beta, true, botColor);

          this.board[m.fromR][m.fromC] = piece;
          this.board[m.toR][m.toC] = savedTo;
          this.enPassant = savedEp;

          minEval = Math.min(minEval, evalScore);
          beta = Math.min(beta, evalScore);
          if (beta <= alpha) break;
        }
        return minEval;
      }
    },

    _evaluateBoard: function (botColor) {
      let score = 0;
      const enemyColor = botColor === 'W' ? 'B' : 'W';

      // Piece-square tables for positional evaluation
      const pawnTable = [
        [0,  0,  0,  0,  0,  0,  0,  0],
        [5, 10, 10,-20,-20, 10, 10,  5],
        [5, -5,-10,  0,  0,-10, -5,  5],
        [0,  0,  0, 20, 20,  0,  0,  0],
        [5,  5, 10, 25, 25, 10,  5,  5],
        [10, 10, 20, 30, 30, 20, 10, 10],
        [50, 50, 50, 50, 50, 50, 50, 50],
        [0,  0,  0,  0,  0,  0,  0,  0]
      ];

      const knightTable = [
        [-50,-40,-30,-30,-30,-30,-40,-50],
        [-40,-20,  0,  5,  5,  0,-20,-40],
        [-30,  5, 10, 15, 15, 10,  5,-30],
        [-30,  0, 15, 20, 20, 15,  0,-30],
        [-30,  5, 15, 20, 20, 15,  5,-30],
        [-30,  0, 10, 15, 15, 10,  0,-30],
        [-40,-20,  0,  0,  0,  0,-20,-40],
        [-50,-40,-30,-30,-30,-30,-40,-50]
      ];

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (!p) continue;

          let pieceScore = PIECE_VALUE[p.type] * 100;

          // Positional bonus
          if (p.type === 'P') {
            const tableR = p.color === 'W' ? r : 7 - r;
            pieceScore += pawnTable[tableR][c];
          } else if (p.type === 'N') {
            const tableR = p.color === 'W' ? r : 7 - r;
            pieceScore += knightTable[tableR][c];
          } else {
            // General center bonus for all other pieces
            const centerDist = Math.abs(r - 3.5) + Math.abs(c - 3.5);
            pieceScore += (7 - centerDist) * 2;
          }

          if (p.color === botColor) {
            score += pieceScore;
          } else {
            score -= pieceScore;
          }
        }
      }

      return score;
    }
  };
})();
