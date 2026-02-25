import { Component, OnInit, OnDestroy, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { SignalRService } from '../../services/signalr.service';
import { AuthService } from '../../services/auth.service';
import { GameState, PlayerState, CardPlayedEvent } from '../../models/game.model';
import { CardComponent } from '../../components/card/card.component';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
    selector: 'app-gameplay',
    standalone: true,
    imports: [CommonModule, CardComponent, MatButtonModule, MatIconModule],
    template: `
    <div class="game-table-container">
      <!-- Game Board / Table -->
      <div class="game-table">
        <div class="table-center">
          <div class="played-cards-area">
            <div class="played-card-slot" *ngFor="let card of playedCards()">
              <app-card [cardString]="card" [played]="true" />
            </div>
            <div class="table-info" *ngIf="playedCards().length === 0">
              <span class="table-icon">🎴</span>
              <p>Game Table</p>
            </div>
          </div>

          <!-- Current Status Overlay -->
          <div class="status-overlay" *ngIf="!isGameOver()">
            <div class="turn-indicator" [class.your-turn]="isMyTurn()">
              <mat-icon>{{ isMyTurn() ? 'star' : 'hourglass_empty' }}</mat-icon>
              <span>{{ isMyTurn() ? "It's Your Turn!" : (currentTurnUsername() + "'s Turn") }}</span>
            </div>
          </div>

          <!-- Winner Overlay -->
          <div class="winner-overlay" *ngIf="isGameOver()">
            <div class="winner-card card-glass">
              <div class="winner-trophy">🏆</div>
              <h2>Congratulations!</h2>
              <p><span class="winner-name">{{ winnerUsername() }}</span> has won the game!</p>
              <button class="btn btn-primary mt-2" (click)="returnToDashboard()">
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>

        <!-- Other Players -->
        <div class="opponents">
          <div class="opponent" *ngFor="let p of otherPlayers()" 
               [class.active-turn]="p.userId === currentTurnUserId()">
            <div class="opponent-avatar">
              {{ p.username.charAt(0).toUpperCase() }}
              <div class="turn-glow" *ngIf="p.userId === currentTurnUserId()"></div>
            </div>
            <div class="opponent-info">
              <span class="opponent-name">{{ p.username }}</span>
              <div class="opponent-cards">
                <span class="card-count-badge">🎴 {{ p.cardsRemaining }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Player Hand UI (Sticky at bottom) -->
      <div class="player-controls-area">
        <div class="player-hand-wrapper">
          <div class="hand-header">
            <h3>Your Hand</h3>
            <span class="hand-count">{{ myHand().length }} cards remaining</span>
          </div>
          
          <div class="player-hand">
            <div class="card-container" *ngFor="let card of myHand()">
              <app-card 
                [cardString]="card" 
                [selected]="selectedCard() === card"
                (cardSelect)="onCardSelect($event)" />
            </div>
          </div>

          <div class="hand-actions">
            <button class="btn btn-gold btn-lg play-btn" 
                    [disabled]="!isMyTurn() || !selectedCard() || isGameOver()"
                    (click)="playSelectedCard()">
              <mat-icon>play_arrow</mat-icon> Play Selected Card
            </button>
          </div>
        </div>
      </div>

      <!-- Error / Notification Toast -->
      <div class="toast-error" *ngIf="errorMsg()">
        <mat-icon>error</mat-icon>
        <span>{{ errorMsg() }}</span>
        <button (click)="errorMsg.set('')"><mat-icon>close</mat-icon></button>
      </div>
    </div>
  `,
    styles: [`
    .game-table-container {
      height: calc(100vh - 64px);
      display: flex;
      flex-direction: column;
      background: #05070a;
      overflow: hidden;
      position: relative;
    }

    .game-table {
      flex: 1;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2rem;
    }

    .table-center {
      width: 600px;
      height: 350px;
      background: radial-gradient(circle at center, #1e293b 0%, #0f172a 100%);
      border: 4px solid #334155;
      border-radius: 180px;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 0 100px rgba(0,0,0,0.5), inset 0 0 60px rgba(0,0,0,0.5);
    }

    .played-cards-area {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: -20px;
      flex-wrap: wrap;
      max-width: 400px;
    }

    .played-card-slot {
      margin: 0 -15px;
      transform: rotate(var(--rotation, 0deg));
    }

    .table-info {
      text-align: center;
      color: var(--text-muted);
      opacity: 0.3;
    }
    .table-icon { font-size: 4rem; display: block; margin-bottom: 0.5rem; }

    .opponents {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      pointer-events: none;
    }

    .opponent {
      position: absolute;
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      transition: all 0.3s;
    }

    /* Positioning opponents around the table */
    .opponent:nth-child(1) { top: 10%; left: 50%; transform: translateX(-50%); }
    .opponent:nth-child(2) { top: 50%; left: 10%; transform: translateY(-50%); }
    .opponent:nth-child(3) { top: 50%; right: 10%; transform: translateY(-50%); }

    .opponent-avatar {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: #1e2124;
      border: 3px solid #334155;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.5rem;
      font-weight: 800;
      color: white;
      position: relative;
    }

    .active-turn .opponent-avatar {
      border-color: var(--accent-blue);
      box-shadow: 0 0 20px rgba(59,130,246,0.6);
    }

    .turn-glow {
      position: absolute;
      inset: -5px;
      border-radius: 50%;
      border: 2px solid var(--accent-blue);
      animation: pulse-glow 2s infinite;
    }

    @keyframes pulse-glow {
      0% { transform: scale(1); opacity: 0.8; }
      100% { transform: scale(1.2); opacity: 0; }
    }

    .opponent-name { font-weight: 600; font-size: 0.9rem; color: #e2e8f0; }
    .card-count-badge {
      background: rgba(0,0,0,0.5);
      padding: 0.2rem 0.6rem;
      border-radius: 999px;
      font-size: 0.75rem;
      color: var(--accent-gold);
      border: 1px solid rgba(245,158,11,0.3);
    }

    .status-overlay {
      position: absolute;
      bottom: -60px;
      left: 50%;
      transform: translateX(-50%);
    }

    .turn-indicator {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.6rem 1.25rem;
      background: rgba(15,23,42,0.8);
      backdrop-filter: blur(8px);
      border: 1px solid var(--border);
      border-radius: 999px;
      color: var(--text-secondary);
      font-weight: 600;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    }

    .turn-indicator.your-turn {
      border-color: var(--accent-blue);
      color: var(--accent-blue);
      box-shadow: 0 0 20px rgba(59,130,246,0.3);
    }

    .winner-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.8);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2000;
      backdrop-filter: blur(10px);
    }

    .winner-card {
      text-align: center;
      padding: 4rem;
      border-radius: var(--radius-xl);
      max-width: 400px;
    }

    .winner-trophy { font-size: 5rem; margin-bottom: 1rem; animation: bounce 2s infinite; }
    .winner-name { color: var(--accent-gold); font-weight: 800; }

    @keyframes bounce {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-20px); }
    }

    .player-controls-area {
      background: rgba(11, 15, 26, 0.95);
      border-top: 1px solid var(--border);
      padding: 1.5rem 2rem;
      backdrop-filter: blur(20px);
    }

    .player-hand-wrapper {
      max-width: 1000px;
      margin: 0 auto;
    }

    .hand-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1rem;
    }

    .hand-header h3 { font-size: 1.1rem; color: var(--text-secondary); }
    .hand-count { font-size: 0.85rem; color: var(--text-muted); }

    .player-hand {
      display: flex;
      justify-content: center;
      gap: 0.5rem;
      padding: 1rem 0 2rem;
      min-height: 140px;
    }

    .card-container {
      transition: transform 0.2s;
    }

    .hand-actions {
      display: flex;
      justify-content: center;
    }

    .play-btn {
      min-width: 250px;
      padding: 1rem !important;
      font-size: 1.1rem !important;
    }

    .toast-error {
      position: fixed;
      top: 80px;
      right: 20px;
      background: #dc2626;
      color: white;
      padding: 1rem;
      border-radius: 8px;
      display: flex;
      align-items: center;
      gap: 1rem;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      z-index: 3000;
      animation: slide-in 0.3s ease;
    }

    @keyframes slide-in {
      from { transform: translateX(100%); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
  `]
})
export class GameplayComponent implements OnInit, OnDestroy {
    // Game State (as signals for reactivity)
    gameState = signal<GameState | null>(null);
    myHand = signal<string[]>([]);
    playedCards = signal<string[]>([]);
    currentTurnUserId = signal<number>(0);
    currentTurnUsername = signal<string>('');
    isGameOver = signal<boolean>(false);
    winnerUsername = signal<string>('');
    errorMsg = signal<string>('');
    selectedCard = signal<string | null>(null);

    currentUserId = 0;
    roomId = 0;
    private subs: Subscription[] = [];

    // Computed views
    isMyTurn = computed(() => this.currentTurnUserId() === this.currentUserId);

    otherPlayers = computed(() => {
        const all = this.gameState()?.players || [];
        return all.filter(p => p.userId !== this.currentUserId);
    });

    constructor(
        private route: ActivatedRoute,
        private router: Router,
        private signalR: SignalRService,
        private authService: AuthService
    ) { }

    ngOnInit(): void {
        this.currentUserId = this.authService.getUserId();
        this.roomId = +this.route.snapshot.paramMap.get('id')!;

        // Initial state might come from router history
        const navState = history.state;
        if (navState && navState.gameState) {
            this.updateState(navState.gameState);
        }

        // Connect SignalR if not already
        this.signalR.startConnection().then(() => {
            // Re-join room to receive updates
            this.signalR.joinRoom(this.roomId);
        });

        // Subscriptions
        this.subs.push(
            this.signalR.gameStarted$.subscribe(state => this.updateState(state)),

            this.signalR.cardPlayed$.subscribe(event => {
                this.playedCards.set(event.playedCards);
                this.currentTurnUserId.set(event.currentTurnUserId);
                this.currentTurnUsername.set(event.currentTurnUsername);

                // Update player counts in state
                const state = this.gameState();
                if (state) {
                    state.players = event.players;
                    state.currentTurnUserId = event.currentTurnUserId;
                    state.currentTurnUsername = event.currentTurnUsername;
                    state.playedCards = event.playedCards;
                    this.gameState.set({ ...state });
                }
            }),

            this.signalR.handUpdated$.subscribe(hand => {
                this.myHand.set(hand);
                this.selectedCard.set(null);
            }),

            this.signalR.gameOver$.subscribe(data => {
                this.isGameOver.set(true);
                this.winnerUsername.set(data.winnerUsername);
            }),

            this.signalR.error$.subscribe(msg => {
                this.errorMsg.set(msg);
                setTimeout(() => this.errorMsg.set(''), 5000);
            })
        );
    }

    private updateState(state: GameState): void {
        this.gameState.set(state);
        if (state.yourHand) this.myHand.set(state.yourHand);
        this.playedCards.set(state.playedCards || []);
        this.currentTurnUserId.set(state.currentTurnUserId);
        this.currentTurnUsername.set(state.currentTurnUsername);
        this.isGameOver.set(state.isGameOver);
        if (state.winnerUsername) this.winnerUsername.set(state.winnerUsername);
    }

    onCardSelect(card: string): void {
        if (this.isMyTurn()) {
            this.selectedCard.set(this.selectedCard() === card ? null : card);
        }
    }

    playSelectedCard(): void {
        const card = this.selectedCard();
        if (card && this.isMyTurn()) {
            this.signalR.playCard(this.roomId, card);
        }
    }

    returnToDashboard(): void {
        this.router.navigate(['/dashboard']);
    }

    ngOnDestroy(): void {
        this.subs.forEach(s => s.unsubscribe());
    }
}
