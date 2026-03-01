import { Component, OnInit, OnDestroy, signal, computed, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { SignalRService } from '../../services/signalr.service';
import { AuthService } from '../../services/auth.service';
import { GameState, PlayerState, CardPlayedEvent } from '../../models/game.model';

interface ChatMsg { userId: number; username: string; message: string; timestamp: string; }
interface TrickSlot { userId: number; username: string; card: string; }

@Component({
  selector: 'app-gameplay',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="game-wrap">
    <!-- Ambient particles -->
    <div class="particles">
      <div class="particle" *ngFor="let p of particles" [style.left.%]="p.x" [style.animationDuration.s]="p.d" [style.animationDelay.s]="p.dl"></div>
    </div>

    <!-- TURN INDICATOR -->
    <div class="turn-strip">
      <div class="turn-badge" [class.your-turn]="isMyTurn()" [class.waiting]="!isMyTurn() && !isGameOver()">
        <span class="turn-icon">{{ isGameOver() ? '🏆' : (isMyTurn() ? '⚡' : '⏳') }}</span>
        <span class="turn-text">
          {{ isGameOver() ? 'Game Over! ' + winnerUsername() + ' wins!' :
             (isMyTurn() ? 'YOUR TURN' : currentTurnUsername() + "'s Turn") }}
        </span>
      </div>
      <div class="round-chip">
        <span class="chip-icon">🎯</span>
        <span>Round {{ currentRound() }}/{{ totalRounds() }}</span>
      </div>
      <button class="leave-btn" (click)="leaveGame()">
        <span>🚪</span> Leave
      </button>
    </div>

    <!-- MAIN LAYOUT -->
    <div class="game-layout">

      <!-- LEFT SEAT -->
      <div class="seat seat-left" *ngIf="seatLeft() as p">
        <div class="player-hud" [class.active]="isPlayerTurn(p.userId)">
          <div class="hud-glow" *ngIf="isPlayerTurn(p.userId)"></div>
          <div class="hud-avatar" [class.turn-ring]="isPlayerTurn(p.userId)">
            {{ p.username.charAt(0).toUpperCase() }}
          </div>
          <div class="hud-name">{{ p.username }}</div>
          <div class="hud-row"><span class="hud-icon">🃏</span> {{ p.cardsRemaining }}</div>
          <div class="hud-row score-row"><span class="hud-icon">⭐</span> {{ getScore(p.userId) }}</div>
          <div class="hud-status">{{ getStatus(p.userId) }}</div>
          <div class="card-fan">
            <div class="fan-card" *ngFor="let i of getFanCards(p.cardsRemaining); let idx = index"
                 [style.transform]="'rotate(' + (idx * 8 - (getFanCards(p.cardsRemaining).length * 4)) + 'deg)'"></div>
          </div>
        </div>
      </div>

      <!-- CENTER -->
      <div class="center-col">
        <!-- TOP SEAT -->
        <div class="seat seat-top" *ngIf="seatTop() as p">
          <div class="player-hud" [class.active]="isPlayerTurn(p.userId)">
            <div class="hud-glow" *ngIf="isPlayerTurn(p.userId)"></div>
            <div class="hud-avatar" [class.turn-ring]="isPlayerTurn(p.userId)">
              {{ p.username.charAt(0).toUpperCase() }}
            </div>
            <div class="hud-name">{{ p.username }}</div>
            <div class="hud-row"><span class="hud-icon">🃏</span> {{ p.cardsRemaining }}</div>
            <div class="hud-row score-row"><span class="hud-icon">⭐</span> {{ getScore(p.userId) }}</div>
            <div class="hud-status">{{ getStatus(p.userId) }}</div>
            <div class="card-fan">
              <div class="fan-card" *ngFor="let i of getFanCards(p.cardsRemaining); let idx = index"
                   [style.transform]="'rotate(' + (idx * 8 - (getFanCards(p.cardsRemaining).length * 4)) + 'deg)'"></div>
            </div>
          </div>
        </div>

        <!-- TABLE -->
        <div class="table-zone">
          <div class="table-felt">
            <!-- Trick Reveal -->
            <div class="trick-reveal" *ngIf="trickResult()">
              <div class="reveal-cards">
                <div class="reveal-slot" *ngFor="let s of revealedSlots">
                  <div class="r-card" [class.red]="isRedCard(s.card)" [class.winner-card]="s.card === winningCard">
                    <span class="r-val">{{ getCardValue(s.card) }}</span>
                    <span class="r-suit">{{ getCardSuit(s.card) }}</span>
                  </div>
                  <span class="r-name" [class.winner-name]="s.card === winningCard">{{ s.username }}</span>
                </div>
              </div>
              <div class="result-banner">{{ trickResult() }}</div>
            </div>

            <!-- Trick In Progress -->
            <div class="trick-progress" *ngIf="!trickResult() && trickSlots.length > 0">
              <div class="t-slot" *ngFor="let s of trickSlots">
                <div class="t-card" *ngIf="s.card !== 'HIDDEN'" [class.red]="isRedCard(s.card)">
                  <span class="t-val">{{ getCardValue(s.card) }}</span>
                  <span class="t-suit">{{ getCardSuit(s.card) }}</span>
                </div>
                <div class="t-card face-down" *ngIf="s.card === 'HIDDEN'">
                  <div class="fd-pattern"></div>
                </div>
                <span class="t-label">{{ s.username }}</span>
              </div>
            </div>

            <!-- Empty Table -->
            <div class="table-empty" *ngIf="!trickResult() && trickSlots.length === 0">
              <div class="empty-glow">🎴</div>
              <p>{{ isMyTurn() ? 'Pick a card from your hand!' : 'Waiting for play...' }}</p>
            </div>
          </div>
        </div>

        <!-- MY HAND -->
        <div class="my-zone" [class.active-hand]="isMyTurn() && !isGameOver()">
          <div class="my-hud">
            <div class="my-avatar">{{ myInitial }}</div>
            <div class="my-details">
              <div class="my-name">You</div>
              <div class="my-stats">🃏 {{ myHand().length }} · ⭐ {{ getScore(currentUserId) }}</div>
            </div>
            <div class="my-status" [class.your-turn-status]="isMyTurn()">{{ isMyTurn() ? '⚡ Your Turn!' : 'Waiting...' }}</div>
          </div>
          <div class="hand-row">
            <div class="hand-card"
                 *ngFor="let c of myHand(); let idx = index"
                 [class.playable]="isMyTurn() && !isGameOver()"
                 [class.red]="isRedCard(c)"
                 [style.transform]="getCardTransform(idx)"
                 [style.zIndex]="idx"
                 (click)="playCard(c)">
              <span class="hc-val">{{ getCardValue(c) }}</span>
              <span class="hc-suit">{{ getCardSuit(c) }}</span>
              <span class="hc-suit-bg">{{ getCardSuit(c) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT SEAT -->
      <div class="seat seat-right" *ngIf="seatRight() as p">
        <div class="player-hud" [class.active]="isPlayerTurn(p.userId)">
          <div class="hud-glow" *ngIf="isPlayerTurn(p.userId)"></div>
          <div class="hud-avatar" [class.turn-ring]="isPlayerTurn(p.userId)">
            {{ p.username.charAt(0).toUpperCase() }}
          </div>
          <div class="hud-name">{{ p.username }}</div>
          <div class="hud-row"><span class="hud-icon">🃏</span> {{ p.cardsRemaining }}</div>
          <div class="hud-row score-row"><span class="hud-icon">⭐</span> {{ getScore(p.userId) }}</div>
          <div class="hud-status">{{ getStatus(p.userId) }}</div>
          <div class="card-fan">
            <div class="fan-card" *ngFor="let i of getFanCards(p.cardsRemaining); let idx = index"
                 [style.transform]="'rotate(' + (idx * 8 - (getFanCards(p.cardsRemaining).length * 4)) + 'deg)'"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- CHAT PANEL -->
    <div class="chat-panel" [class.open]="chatOpen">
      <div class="chat-tab" (click)="toggleChat()">
        💬
        <span class="badge" *ngIf="unreadCount > 0">{{ unreadCount }}</span>
      </div>
      <div class="chat-box" *ngIf="chatOpen">
        <div class="chat-head">
          <span>💬 Game Chat</span>
          <button class="chat-close" (click)="chatOpen = false">✕</button>
        </div>
        <div class="chat-msgs" #chatScroll>
          <div class="msg" *ngFor="let m of chatMessages" [class.mine]="m.userId == currentUserId">
            <div class="msg-meta">{{ m.userId == currentUserId ? 'You' : m.username }} · {{ m.timestamp }}</div>
            <div class="msg-body">{{ m.message }}</div>
          </div>
          <div class="chat-placeholder" *ngIf="chatMessages.length === 0">No messages yet. Say hi! 👋</div>
        </div>
        <form class="chat-form" (ngSubmit)="sendChat()">
          <input type="text" [(ngModel)]="chatInput" name="chatMsg" placeholder="Type a message..." maxlength="200" autocomplete="off" />
          <button type="submit">➤</button>
        </form>
      </div>
    </div>

    <!-- WINNER OVERLAY -->
    <div class="winner-overlay" *ngIf="isGameOver()">
      <div class="winner-modal">
        <div class="w-sparkle">🏆</div>
        <h2>Game Over!</h2>
        <p><span class="w-winner">{{ winnerUsername() }}</span> wins the game!</p>
        <div class="w-scores">
          <div class="w-row" *ngFor="let p of allPlayers()">
            <span class="w-name">{{ p.username }}</span>
            <span class="w-pts">⭐ {{ getScore(p.userId) }}</span>
          </div>
        </div>
        <button class="btn-primary" (click)="returnToDashboard()">🏠 Back to Dashboard</button>
      </div>
    </div>

    <!-- TOAST -->
    <div class="toast-msg" *ngIf="notification()">{{ notification() }}</div>
  </div>
  `,
  styles: [`
    @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;800&display=swap');

    :host { font-family: 'Inter', 'Poppins', sans-serif; }

    /* ====== GLOBAL ====== */
    .game-wrap {
      height: 100vh; display: flex; flex-direction: column;
      background: linear-gradient(160deg, #020617 0%, #0a1628 30%, #0d1f3c 60%, #040b18 100%);
      overflow: hidden; position: relative; color: #e2e8f0;
    }

    /* Particles */
    .particles { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 0; }
    .particle {
      position: absolute; bottom: -10px; width: 3px; height: 3px; border-radius: 50%;
      background: rgba(59,130,246,0.3);
      animation: float-up linear infinite;
    }
    @keyframes float-up {
      0% { transform: translateY(0) scale(1); opacity: 0; }
      10% { opacity: 1; }
      90% { opacity: 0.3; }
      100% { transform: translateY(-100vh) scale(0); opacity: 0; }
    }

    /* ====== TURN STRIP ====== */
    .turn-strip {
      display: flex; align-items: center; justify-content: center; gap: 0.8rem;
      padding: 0.5rem 1.2rem; position: relative; z-index: 10;
      background: rgba(0,0,0,0.4); backdrop-filter: blur(12px);
      border-bottom: 1px solid rgba(255,255,255,0.04); flex-shrink: 0;
    }
    .turn-badge {
      display: inline-flex; align-items: center; gap: 0.5rem;
      padding: 0.45rem 1.5rem; border-radius: 99px;
      font-family: 'Orbitron', sans-serif; font-size: 0.8rem; font-weight: 600;
      background: rgba(255,255,255,0.03); border: 2px solid #1e3050; color: #64748b;
      transition: all 0.4s ease;
    }
    .turn-badge.your-turn {
      border-color: #f59e0b; color: #fbbf24;
      background: linear-gradient(135deg, rgba(245,158,11,0.08), rgba(217,119,6,0.04));
      box-shadow: 0 0 25px rgba(245,158,11,0.15), inset 0 0 15px rgba(245,158,11,0.05);
      animation: turn-pulse 2s infinite;
    }
    .turn-icon { font-size: 1rem; }
    .turn-text { letter-spacing: 0.5px; }
    @keyframes turn-pulse {
      0%,100% { box-shadow: 0 0 20px rgba(245,158,11,0.12); }
      50% { box-shadow: 0 0 35px rgba(245,158,11,0.25); }
    }
    .round-chip {
      display: flex; align-items: center; gap: 0.3rem;
      padding: 0.3rem 0.8rem; border-radius: 99px;
      background: linear-gradient(135deg, rgba(59,130,246,0.1), rgba(99,102,241,0.06));
      border: 1px solid rgba(59,130,246,0.2);
      font-family: 'Orbitron', sans-serif; font-size: 0.65rem; font-weight: 600; color: #60a5fa;
    }
    .chip-icon { font-size: 0.7rem; }
    .leave-btn {
      position: absolute; right: 1.5rem;
      display: flex; align-items: center; gap: 0.5rem;
      padding: 0.5rem 1.2rem; border: 2px solid rgba(239,68,68,0.5);
      border-radius: 12px; background: rgba(239,68,68,0.15); color: #fca5a5;
      font-size: 0.85rem; font-weight: 800; text-transform: uppercase;
      cursor: pointer; transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 0 4px 15px rgba(239,68,68,0.2);
    }
    .leave-btn:hover { 
      background: rgba(239,68,68,0.3); border-color: rgba(239,68,68,0.8);
      box-shadow: 0 6px 25px rgba(239,68,68,0.4); transform: translateY(-2px);
      color: #fff;
    }

    /* ====== LAYOUT ====== */
    .game-layout { flex: 1; display: flex; justify-content: center; align-items: stretch; min-height: 0; position: relative; z-index: 1; padding: 0 2rem; }
    .center-col { flex: 0 1 650px; display: flex; flex-direction: column; min-width: 0; margin: 0 2rem; }

    /* ====== SEATS ====== */
    .seat { display: flex; align-items: center; justify-content: center; }
    .seat-left, .seat-right { width: 150px; flex-shrink: 0; padding: 0.3rem 0; }
    .seat-left { margin-right: -20px; }
    .seat-right { margin-left: -20px; }
    .seat-top { padding: 0.4rem 0; display: flex; justify-content: center; }

    /* ====== PLAYER HUD ====== */
    .player-hud {
      position: relative; padding: 1rem 0.8rem; text-align: center; width: 140px;
      background: linear-gradient(145deg, rgba(15,23,42,0.9), rgba(30,41,59,0.6));
      border: 1px solid rgba(51,65,85,0.4); border-radius: 18px;
      backdrop-filter: blur(10px); transition: all 0.4s ease;
    }
    .player-hud.horizontal {
      display: flex; align-items: center; gap: 0.8rem;
      width: auto; padding: 0.6rem 1.4rem; text-align: left;
    }
    .player-hud.active {
      border-color: rgba(59,130,246,0.5);
      box-shadow: 0 0 20px rgba(59,130,246,0.12);
    }
    .hud-glow {
      position: absolute; inset: -2px; border-radius: 20px;
      background: linear-gradient(135deg, rgba(59,130,246,0.15), transparent, rgba(99,102,241,0.1));
      z-index: -1; animation: hud-pulse 2.5s infinite;
    }
    @keyframes hud-pulse { 0%,100% { opacity: 0.5; } 50% { opacity: 1; } }
    .hud-avatar {
      width: 48px; height: 48px; border-radius: 50%; margin: 0 auto 0.4rem;
      background: linear-gradient(135deg, #334155, #475569);
      display: flex; align-items: center; justify-content: center;
      font-size: 1.2rem; font-weight: 800; color: white;
      border: 2px solid transparent; transition: all 0.4s ease;
    }
    .horizontal .hud-avatar { margin: 0; width: 42px; height: 42px; }
    .hud-avatar.turn-ring {
      background: linear-gradient(135deg, #3b82f6, #8b5cf6);
      border-color: rgba(99,102,241,0.5);
      box-shadow: 0 0 18px rgba(59,130,246,0.35);
      animation: ring-glow 2s infinite;
    }
    @keyframes ring-glow { 0%,100% { box-shadow: 0 0 12px rgba(59,130,246,0.3); } 50% { box-shadow: 0 0 25px rgba(59,130,246,0.5); } }
    .hud-name { font-weight: 700; font-size: 0.85rem; color: #f1f5f9; margin-bottom: 0.2rem; }
    .hud-row { font-size: 0.75rem; color: #94a3b8; display: flex; align-items: center; justify-content: center; gap: 0.25rem; }
    .score-row { color: #fbbf24; font-weight: 600; }
    .hud-icon { font-size: 0.7rem; }
    .hud-info { text-align: left; }
    .hud-stats { font-size: 0.72rem; color: #94a3b8; }
    .hud-status {
      margin-top: 0.3rem; font-size: 0.6rem; font-weight: 600; text-transform: uppercase;
      letter-spacing: 0.5px; color: #475569;
    }
    .hud-status.sm { margin-top: 0.15rem; }

    /* Card Fan */
    .card-fan { display: flex; justify-content: center; margin-top: 0.5rem; position: relative; height: 28px; }
    .horizontal-fan { margin-top: 0; margin-left: 0.5rem; height: 24px; }
    .fan-card {
      width: 18px; height: 25px; border-radius: 3px; position: absolute;
      background: linear-gradient(145deg, #1e3a5f, #2d5a87);
      border: 1px solid rgba(74,144,217,0.4);
      transform-origin: bottom center;
      box-shadow: 0 1px 3px rgba(0,0,0,0.3);
    }

    /* ====== TABLE ====== */
    .table-zone {
      flex: 1; display: flex; align-items: center; justify-content: center;
      min-height: 0; position: relative;
    }
    .table-felt {
      position: relative; width: min(560px, 92%); height: min(280px, 82%);
      background: radial-gradient(ellipse at center,
        rgba(20,40,65,0.9) 0%, rgba(12,24,40,0.95) 50%, rgba(8,16,28,1) 100%);
      border: 2px solid rgba(50,80,120,0.3); border-radius: 140px;
      display: flex; align-items: center; justify-content: center;
      box-shadow:
        inset 0 0 50px rgba(0,0,0,0.4),
        0 0 40px rgba(30,60,100,0.08),
        0 0 80px rgba(20,40,80,0.04);
      overflow: visible;
    }
    .table-felt::before {
      content: ''; position: absolute; inset: 0; border-radius: 140px;
      background: linear-gradient(135deg, transparent 30%, rgba(59,130,246,0.02) 50%, transparent 70%);
    }

    /* Trick cards */
    .trick-progress, .reveal-cards { display: flex; gap: 1.5rem; justify-content: center; }
    .t-slot, .reveal-slot { text-align: center; }
    .t-card, .r-card {
      width: 62px; height: 88px; background: white; color: #1a1a2e;
      border-radius: 8px; display: flex; flex-direction: column;
      align-items: center; justify-content: center;
      box-shadow: 0 5px 18px rgba(0,0,0,0.4), 0 0 4px rgba(255,255,255,0.1);
      animation: card-land 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
      position: relative; overflow: hidden;
    }
    .t-card.red, .r-card.red { color: #dc2626; }
    .t-card.face-down {
      background: linear-gradient(145deg, #1a3a5f, #264a75);
      border: 2px solid rgba(74,139,217,0.4);
    }
    .fd-pattern {
      width: 36px; height: 50px; border-radius: 4px;
      border: 1.5px solid rgba(74,139,217,0.25);
      background: repeating-linear-gradient(45deg, transparent, transparent 3px, rgba(74,139,217,0.06) 3px, rgba(74,139,217,0.06) 6px);
    }
    .t-val, .r-val { font-size: 1.1rem; font-weight: 900; line-height: 1; }
    .t-suit, .r-suit { font-size: 1.25rem; line-height: 1; }
    .t-label, .r-name { font-size: 0.6rem; color: #64748b; margin-top: 0.2rem; display: block; }
    .r-card.winner-card {
      border: 2px solid #f59e0b;
      box-shadow: 0 0 20px rgba(245,158,11,0.35), 0 4px 16px rgba(0,0,0,0.3);
    }
    .winner-name { color: #fbbf24 !important; font-weight: 700; }
    .trick-reveal { text-align: center; animation: reveal-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1); }
    .result-banner {
      margin-top: 0.4rem; font-family: 'Orbitron', sans-serif;
      font-size: 0.75rem; font-weight: 700; color: #fbbf24;
      text-shadow: 0 0 10px rgba(245,158,11,0.3);
    }
    @keyframes card-land {
      0% { transform: translateY(-30px) scale(0.7) rotate(-5deg); opacity: 0; }
      100% { transform: translateY(0) scale(1) rotate(0deg); opacity: 1; }
    }
    @keyframes reveal-pop {
      0% { transform: scale(0.5); opacity: 0; }
      60% { transform: scale(1.06); }
      100% { transform: scale(1); opacity: 1; }
    }
    .table-empty { text-align: center; color: #334155; }
    .empty-glow { font-size: 2.2rem; filter: drop-shadow(0 0 8px rgba(59,130,246,0.15)); margin-bottom: 0.2rem; }
    .table-empty p { font-size: 0.72rem; margin: 0; }

    /* ====== MY ZONE ====== */
    .my-zone {
      width: 100%; box-sizing: border-box; flex-shrink: 0; padding: 0.5rem 2rem 0.7rem;
      background: linear-gradient(180deg, rgba(7,11,20,0.0), rgba(7,11,20,0.95) 30%);
      border-top: 1px solid rgba(30,50,80,0.3);
      transition: all 0.4s ease;
      display: flex; flex-direction: column; align-items: center;
    }
    .my-zone.active-hand {
      border-top-color: rgba(245,158,11,0.3);
      box-shadow: 0 -4px 20px rgba(245,158,11,0.06);
    }
    .my-hud {
      display: flex; align-items: center; gap: 0.6rem;
      margin-bottom: 0.3rem; padding: 0 0.5rem;
    }
    .my-avatar {
      width: 34px; height: 34px; border-radius: 50%;
      background: linear-gradient(135deg, #3b82f6, #7c3aed);
      display: flex; align-items: center; justify-content: center;
      font-size: 0.85rem; font-weight: 800; color: white;
    }
    .my-details { flex: 1; }
    .my-name { font-weight: 700; font-size: 0.82rem; }
    .my-stats { font-size: 0.7rem; color: #94a3b8; }
    .my-status {
      font-family: 'Orbitron', sans-serif; font-size: 0.6rem; font-weight: 600;
      color: #475569; text-transform: uppercase; letter-spacing: 0.5px;
    }
    .your-turn-status { color: #fbbf24; text-shadow: 0 0 8px rgba(245,158,11,0.25); }

    /* Hand Cards */
    .hand-row {
      display: flex; justify-content: center; padding: 1.5rem 0 0.5rem;
      perspective: 1000px; width: 100%; position: relative;
    }
    .hand-card {
      width: 85px; height: 125px; background: linear-gradient(165deg, #ffffff 0%, #f0f0f5 100%);
      color: #1a1a2e; border-radius: 12px; display: flex; flex-direction: column;
      align-items: center; justify-content: center; position: relative;
      box-shadow: -4px 6px 15px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.8);
      margin-left: -32px; flex-shrink: 0;
      border: 1px solid rgba(0,0,0,0.15);
      cursor: not-allowed; opacity: 0.45;
      transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
      user-select: none; overflow: hidden;
      transform-origin: bottom center;
    }
    .hand-card:first-child { margin-left: 0; }
    .hand-card.red { color: #dc2626; }
    .hc-val { font-size: 1.6rem; font-weight: 900; line-height: 1; z-index: 1; }
    .hc-suit { font-size: 1.8rem; line-height: 1; z-index: 1; margin-top: 0.2rem; }
    .hc-suit-bg {
      position: absolute; bottom: -8px; right: -8px; font-size: 4.5rem;
      opacity: 0.04; line-height: 1; pointer-events: none;
    }
    .hand-card.playable { cursor: pointer; opacity: 1; }
    .hand-card.playable:hover {
      transform: translateY(-18px) scale(1.15) !important;
      box-shadow: 0 12px 30px rgba(0,0,0,0.3), 0 0 15px rgba(245,158,11,0.25);
      border-color: #f59e0b; z-index: 100 !important;
    }
    .hand-card.playable:active {
      transform: translateY(-10px) scale(1.05) !important;
      transition-duration: 0.1s;
    }

    /* ====== CHAT ====== */
    .chat-panel { position: absolute; right: 0; bottom: 140px; z-index: 200; }
    .chat-tab {
      position: absolute; right: 10px; top: -42px;
      width: 38px; height: 38px; border-radius: 12px;
      background: linear-gradient(135deg, rgba(15,23,42,0.9), rgba(30,41,59,0.8));
      border: 1px solid rgba(51,65,85,0.4); backdrop-filter: blur(8px);
      display: flex; align-items: center; justify-content: center;
      font-size: 1rem; cursor: pointer; transition: all 0.3s;
    }
    .chat-tab:hover { background: rgba(30,41,59,0.9); border-color: rgba(59,130,246,0.3); }
    .badge {
      position: absolute; top: -5px; right: -5px;
      background: linear-gradient(135deg, #ef4444, #dc2626); color: white;
      font-size: 0.55rem; font-weight: 800; min-width: 18px; height: 18px;
      border-radius: 10px; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 2px 6px rgba(239,68,68,0.4);
    }
    .chat-box {
      width: 280px; height: 340px;
      background: linear-gradient(145deg, rgba(15,23,42,0.95), rgba(20,30,50,0.95));
      border: 1px solid rgba(51,65,85,0.3); border-radius: 16px 0 0 16px;
      backdrop-filter: blur(16px); display: flex; flex-direction: column; overflow: hidden;
      box-shadow: -4px 0 20px rgba(0,0,0,0.3);
    }
    .chat-head {
      display: flex; justify-content: space-between; align-items: center;
      padding: 0.6rem 0.9rem; border-bottom: 1px solid rgba(51,65,85,0.3);
      font-weight: 700; font-size: 0.8rem;
    }
    .chat-close { background: none; border: none; color: #64748b; cursor: pointer; font-size: 0.9rem; }
    .chat-msgs { flex: 1; overflow-y: auto; padding: 0.5rem 0.7rem; display: flex; flex-direction: column; gap: 0.4rem; }
    .msg {
      padding: 0.4rem 0.6rem; border-radius: 10px;
      background: rgba(255,255,255,0.03); max-width: 88%;
    }
    .msg.mine { align-self: flex-end; background: rgba(59,130,246,0.1); border: 1px solid rgba(59,130,246,0.1); }
    .msg-meta { font-size: 0.58rem; color: #475569; margin-bottom: 0.15rem; }
    .msg-body { font-size: 0.78rem; color: #e2e8f0; line-height: 1.3; }
    .chat-placeholder { text-align: center; color: #334155; font-size: 0.72rem; padding: 3rem 0; }
    .chat-form { display: flex; border-top: 1px solid rgba(51,65,85,0.3); }
    .chat-form input {
      flex: 1; border: none; background: transparent; padding: 0.6rem 0.8rem;
      color: #e2e8f0; font-size: 0.78rem; outline: none; font-family: inherit;
    }
    .chat-form button {
      padding: 0.6rem 0.8rem; border: none; background: transparent;
      color: #3b82f6; font-size: 1.1rem; cursor: pointer; transition: all 0.2s;
    }
    .chat-form button:hover { color: #60a5fa; transform: scale(1.1); }

    /* ====== WINNER ====== */
    .winner-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.88);
      display: flex; align-items: center; justify-content: center;
      z-index: 5000; backdrop-filter: blur(10px);
    }
    .winner-modal {
      text-align: center; padding: 2.5rem 3.5rem;
      background: linear-gradient(145deg, #0f172a, #1e293b);
      border: 1px solid rgba(51,65,85,0.4); border-radius: 24px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.5);
    }
    .w-sparkle { font-size: 4rem; margin-bottom: 0.5rem; animation: sparkle 2s infinite; }
    @keyframes sparkle { 0%,100% { transform: scale(1) rotate(0deg); } 25% { transform: scale(1.1) rotate(-5deg); } 75% { transform: scale(1.05) rotate(5deg); } }
    .w-winner { color: #fbbf24; font-weight: 800; font-family: 'Orbitron', sans-serif; }
    .w-scores { margin: 1.2rem 0; }
    .w-row {
      display: flex; justify-content: space-between; gap: 3rem;
      padding: 0.5rem 1rem; margin-bottom: 0.3rem; border-radius: 8px;
      background: rgba(255,255,255,0.02); font-size: 0.9rem;
    }
    .w-pts { color: #fbbf24; font-weight: 700; }
    .btn-primary {
      margin-top: 1rem; padding: 0.7rem 2rem; border: none; border-radius: 12px;
      font-weight: 700; font-size: 0.9rem;
      background: linear-gradient(135deg, #f59e0b, #d97706);
      color: #0f172a; cursor: pointer; transition: all 0.3s;
      box-shadow: 0 4px 15px rgba(245,158,11,0.3);
    }
    .btn-primary:hover { transform: translateY(-2px) scale(1.03); box-shadow: 0 6px 20px rgba(245,158,11,0.4); }
    .btn-primary:active { transform: translateY(0) scale(0.98); }

    .toast-msg {
      position: fixed; top: 80px; right: 20px;
      padding: 0.6rem 1.2rem; border-radius: 12px;
      font-weight: 600; font-size: 0.8rem; z-index: 6000;
      background: linear-gradient(135deg, rgba(59,130,246,0.9), rgba(99,102,241,0.9));
      color: white; backdrop-filter: blur(8px);
      box-shadow: 0 4px 15px rgba(59,130,246,0.3);
      animation: toast-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    @keyframes toast-in { from { transform: translateX(100%) scale(0.8); opacity: 0; } to { transform: none; opacity: 1; } }
  `]
})
export class GameplayComponent implements OnInit, OnDestroy {
  @ViewChild('chatScroll') chatScroll!: ElementRef;

  gameState = signal<GameState | null>(null);
  myHand = signal<string[]>([]);
  playedCards = signal<string[]>([]);
  currentTurnUserId = signal<number>(0);
  currentTurnUsername = signal<string>('');
  isGameOver = signal<boolean>(false);
  winnerUsername = signal<string>('');
  notification = signal<string>('');
  scores = signal<{ [key: string]: number }>({});
  trickResult = signal<string>('');

  trickSlots: TrickSlot[] = [];
  revealedSlots: TrickSlot[] = [];
  winningCard = '';
  myInitial = '';

  chatOpen = false;
  chatMessages: ChatMsg[] = [];
  chatInput = '';
  unreadCount = 0;

  // Ambient particles
  particles = Array.from({ length: 15 }, () => ({
    x: Math.random() * 100,
    d: 8 + Math.random() * 12,
    dl: Math.random() * 8,
  }));

  currentUserId = 0;
  roomId = 0;
  private subs: Subscription[] = [];

  // Use == for type-coerced comparison (string vs number safe)
  isMyTurn = computed(() => this.currentTurnUserId() == this.currentUserId);
  isPlayerTurn(uid: number): boolean { return this.currentTurnUserId() == uid; }
  allPlayers = computed(() => this.gameState()?.players || []);
  otherPlayers = computed(() => this.allPlayers().filter(p => p.userId != this.currentUserId));

  seatTop = computed(() => { const o = this.otherPlayers(); return o.length >= 1 ? o[0] : null; });
  seatLeft = computed(() => { const o = this.otherPlayers(); return o.length >= 2 ? o[1] : null; });
  seatRight = computed(() => { const o = this.otherPlayers(); return o.length >= 3 ? o[2] : null; });

  totalRounds = computed(() => {
    const s = this.gameState();
    if (!s || s.players.length === 0) return 0;
    const total = s.players.reduce((a, p) => a + p.cardsRemaining, 0) + this.playedCards().length;
    return Math.floor(total / s.players.length);
  });
  currentRound = computed(() => {
    const s = this.gameState();
    if (!s || s.players.length === 0) return 0;
    return Math.floor(this.playedCards().length / s.players.length) + 1;
  });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private signalR: SignalRService,
    private authService: AuthService
  ) { }

  ngOnInit(): void {
    this.currentUserId = Number(this.authService.getUserId());
    this.myInitial = this.authService.getUsername()?.charAt(0).toUpperCase() || '?';
    this.roomId = +this.route.snapshot.paramMap.get('id')!;

    const nav = history.state;
    if (nav?.gameState) this.updateState(nav.gameState);

    this.signalR.startConnection().then(() => this.signalR.joinRoom(this.roomId));

    this.subs.push(
      this.signalR.gameStarted$.subscribe((s: any) => {
        if (s.hands) {
          const key = Object.keys(s.hands).find(k => Number(k) === this.currentUserId);
          if (key) s.yourHand = s.hands[key];
        }
        this.updateState(s);
      }),

      this.signalR.cardPlayed$.subscribe((event: any) => {
        this.playedCards.set(event.playedCards);
        this.currentTurnUserId.set(Number(event.currentTurnUserId));
        this.currentTurnUsername.set(event.currentTurnUsername);
        if (event.scores) this.scores.set(event.scores);

        const state = this.gameState();
        if (state) {
          state.players = event.players;
          state.currentTurnUserId = event.currentTurnUserId;
          state.currentTurnUsername = event.currentTurnUsername;
          state.playedCards = event.playedCards;
          this.gameState.set({ ...state });
        }

        if (event.lastTrickResult) {
          const cards: string[] = event.revealedTrickCards || [];
          const playerIds: number[] = event.revealedTrickPlayerIds || [];
          const allP = this.allPlayers();
          this.revealedSlots = cards.map((card: string, i: number) => {
            const uid = playerIds[i];
            const p = allP.find(x => x.userId == uid);
            return { userId: uid, username: p?.username || '?', card };
          });
          this.winningCard = this.extractWinningCard(event.lastTrickResult);
          this.trickResult.set(event.lastTrickResult);
          this.trickSlots = [];
          setTimeout(() => { this.trickResult.set(''); this.revealedSlots = []; }, 2800);
        } else {
          this.trickResult.set('');
          const trickPlayerIds: number[] = event.trickPlayerIds || [];
          const allP = this.allPlayers();
          this.trickSlots = trickPlayerIds.map((uid: number) => {
            const p = allP.find(x => x.userId == uid);
            const username = p?.username || '?';
            if (uid == this.currentUserId) {
              if (uid == event.cardPlayedBy) return { userId: uid, username, card: event.cardPlayed };
              const existing = this.trickSlots.find(s => s.userId == uid);
              return { userId: uid, username, card: existing?.card || 'HIDDEN' };
            }
            return { userId: uid, username, card: 'HIDDEN' };
          });
        }

        if (event.isGameOver) {
          this.isGameOver.set(true);
          this.winnerUsername.set(event.winnerUsername || '');
        }
      }),

      this.signalR.handUpdated$.subscribe(h => this.myHand.set(h)),

      this.signalR.gameOver$.subscribe(d => {
        this.isGameOver.set(true);
        this.winnerUsername.set(d.winnerUsername);
        if ((d as any).scores) this.scores.set((d as any).scores);
      }),

      this.signalR.chatMessage$.subscribe(msg => {
        this.chatMessages.push(msg);
        if (!this.chatOpen && msg.userId != this.currentUserId) this.unreadCount++;
        setTimeout(() => this.scrollChat(), 50);
      }),

      this.signalR.playerLeftGame$.subscribe((event: any) => {
        console.log('[PlayerLeftGame] received:', event);
        this.notification.set(`🚪 ${event.username} left the game!`);
        setTimeout(() => this.notification.set(''), 4000);

        // Data is flat in the event (not nested under gameState)
        const state = this.gameState();
        if (state) {
          state.players = event.players || [];
          state.currentTurnUserId = event.currentTurnUserId;
          state.currentTurnUsername = event.currentTurnUsername;
          state.isGameOver = event.isGameOver;
          this.gameState.set({ ...state });
        }
        this.currentTurnUserId.set(Number(event.currentTurnUserId));
        this.currentTurnUsername.set(event.currentTurnUsername || '');
        if (event.scores) this.scores.set(event.scores);

        // Clear trick state since a player left
        this.trickSlots = [];
        this.revealedSlots = [];
        this.trickResult.set('');

        if (event.isGameOver) {
          this.isGameOver.set(true);
          this.winnerUsername.set(event.winnerUsername || '');
        }
      }),

      this.signalR.error$.subscribe(msg => {
        if (msg.toLowerCase().includes('already in this room')) return;
        this.notification.set(msg);
        setTimeout(() => this.notification.set(''), 3000);
      })
    );
  }

  private updateState(s: any): void {
    this.gameState.set(s);
    if (s.hands) {
      const key = Object.keys(s.hands).find(k => Number(k) === this.currentUserId);
      if (key) this.myHand.set(s.hands[key]);
    } else if (s.yourHand && s.yourHand.length > 0) {
      this.myHand.set(s.yourHand);
    }
    this.playedCards.set(s.playedCards || []);
    this.currentTurnUserId.set(Number(s.currentTurnUserId));
    this.currentTurnUsername.set(s.currentTurnUsername);
    this.isGameOver.set(s.isGameOver);
    if (s.scores) this.scores.set(s.scores);
    if (s.winnerUsername) this.winnerUsername.set(s.winnerUsername);
    this.trickSlots = [];
    this.revealedSlots = [];
    console.log('[DEBUG] updateState:', {
      myUserId: this.currentUserId,
      turnUserId: this.currentTurnUserId(),
      isMyTurn: this.isMyTurn(),
      handSize: this.myHand().length,
      turnUsername: this.currentTurnUsername()
    });
  }

  playCard(card: string): void {
    console.log('[DEBUG] playCard clicked:', {
      card,
      isMyTurn: this.isMyTurn(),
      isGameOver: this.isGameOver(),
      myUserId: this.currentUserId,
      turnUserId: this.currentTurnUserId(),
      typeofMyId: typeof this.currentUserId,
      typeofTurnId: typeof this.currentTurnUserId(),
      roomId: this.roomId
    });
    if (!this.isMyTurn() || this.isGameOver()) {
      if (!this.isMyTurn()) {
        this.notification.set('⏳ Not your turn!');
        setTimeout(() => this.notification.set(''), 2000);
      }
      return;
    }
    this.signalR.playCard(this.roomId, card);
  }

  sendChat(): void {
    if (!this.chatInput.trim()) return;
    this.signalR.sendChatMessage(this.roomId, this.chatInput.trim());
    this.chatInput = '';
  }

  toggleChat(): void {
    this.chatOpen = !this.chatOpen;
    if (this.chatOpen) this.unreadCount = 0;
  }

  async leaveGame(): Promise<void> {
    if (confirm('Leave this game?')) {
      try {
        await this.signalR.leaveRoom(this.roomId);
      } catch (err) {
        console.error('Leave room error:', err);
      }
      this.router.navigate(['/dashboard']);
    }
  }

  getScore(uid: number): number {
    const s = this.scores();
    return s[uid] || s[String(uid)] || 0;
  }

  getStatus(uid: number): string {
    if (this.isGameOver()) return 'Finished';
    return this.currentTurnUserId() == uid ? '🟢 Playing...' : '⏳ Waiting';
  }

  getCardValue(c: string): string { return c.slice(0, -1); }
  getCardSuit(c: string): string { return c.slice(-1); }
  isRedCard(c: string): boolean { const s = c.slice(-1); return s === '♥' || s === '♦'; }

  getFanCards(count: number): number[] {
    return Array.from({ length: Math.min(count, 10) }, (_, i) => i);
  }

  getCardTransform(idx: number): string {
    const total = this.myHand().length;
    const mid = (total - 1) / 2;
    const angle = (idx - mid) * 2.5;
    const yOff = Math.abs(idx - mid) * 1.5;
    return `rotate(${angle}deg) translateY(${yOff}px)`;
  }

  private extractWinningCard(result: string): string {
    const match = result.match(/with (.+)!/);
    return match ? match[1] : '';
  }

  private scrollChat(): void {
    if (this.chatScroll?.nativeElement) {
      this.chatScroll.nativeElement.scrollTop = this.chatScroll.nativeElement.scrollHeight;
    }
  }

  returnToDashboard(): void { this.router.navigate(['/dashboard']); }
  ngOnDestroy(): void { this.subs.forEach(s => s.unsubscribe()); }
}
