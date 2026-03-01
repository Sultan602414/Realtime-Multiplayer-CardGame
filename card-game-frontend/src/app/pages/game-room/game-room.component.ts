import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { SignalRService } from '../../services/signalr.service';
import { AuthService } from '../../services/auth.service';
import { GameService } from '../../services/game.service';
import { Room } from '../../models/game.model';

@Component({
  selector: 'app-game-room',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="page-container">
      <div class="room-wrapper">
        <!-- Room Header -->
        <div class="room-header-card">
          <div>
            <h1>{{ room?.roomName ?? 'Loading...' }}</h1>
            <p>{{ isCreator ? 'You created this room. Start when everyone is ready!' : 'Waiting for the host to start the game' }}</p>
          </div>
          <div class="connection-badge" [class.connected]="isConnected">
            <span class="status-dot" [class.online]="isConnected" [class.offline]="!isConnected"></span>
            {{ isConnected ? 'Connected' : 'Connecting...' }}
          </div>
        </div>

        <!-- Error -->
        <div *ngIf="errorMsg" class="alert alert-error mb-2">⚠ {{ errorMsg }}</div>

        <!-- Players List -->
        <div class="players-section">
          <h2>Players ({{ players.length }}/{{ room?.maxPlayers ?? 4 }})</h2>
          <div class="players-grid">
            <div class="player-slot" *ngFor="let p of players" [class.ready]="readyPlayers.has(p.userId)">
              <div class="player-avatar" [class.ready-avatar]="readyPlayers.has(p.userId)">
                {{ p.username.charAt(0).toUpperCase() }}
              </div>
              <div class="player-info">
                <div class="player-name">
                  {{ p.username }}
                  <span class="you-badge" *ngIf="p.userId === currentUserId">You</span>
                  <span class="host-badge" *ngIf="isRoomCreator(p.userId)">Host</span>
                </div>
                <div class="player-status">
                  <span *ngIf="readyPlayers.has(p.userId)" class="ready-text">✅ Ready</span>
                  <span *ngIf="!readyPlayers.has(p.userId)" class="waiting-text">⏳ Waiting</span>
                </div>
              </div>
            </div>
            <!-- Empty slots -->
            <div class="player-slot empty" *ngFor="let i of emptySlots">
              <div class="player-avatar empty-avatar">?</div>
              <div class="player-name empty-name">Waiting...</div>
            </div>
          </div>
        </div>

        <!-- Chat / Activity Log -->
        <div class="activity-log">
          <h3>Activity</h3>
          <div class="log-entries">
            <div class="log-entry" *ngFor="let entry of activityLog">
              <span class="log-time">{{ entry.time }}</span>
              <span class="log-msg">{{ entry.message }}</span>
            </div>
            <div *ngIf="activityLog.length === 0" class="log-empty">No activity yet...</div>
          </div>
        </div>

        <!-- Actions -->
        <div class="room-actions">
          <button class="btn btn-danger" (click)="leaveRoom()">← Leave Room</button>

          <!-- Non-creator: Ready button -->
          <button *ngIf="!isCreator" class="btn btn-lg"
            [class.btn-ready]="!readyPlayers.has(currentUserId)"
            [class.btn-ready-active]="readyPlayers.has(currentUserId)"
            (click)="toggleReady()">
            {{ readyPlayers.has(currentUserId) ? '✅ Ready!' : '🎯 Ready Up' }}
          </button>

          <!-- Creator: Start button -->
          <button *ngIf="isCreator" class="btn btn-gold btn-lg"
            (click)="startGame()"
            [disabled]="!canStart"
            [title]="!canStart ? 'Wait for all players to be ready (need 2+ players)' : 'Start the game!'">
            🎮 Start Game
          </button>
        </div>

        <!-- Ready status info for creator -->
        <div *ngIf="isCreator && players.length >= 2" class="ready-info">
          <div class="ready-bar">
            <div class="ready-fill" [style.width.%]="readyPercent"></div>
          </div>
          <span class="ready-count">{{ readyCount }}/{{ players.length - 1 }} players ready</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .room-wrapper { max-width: 720px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.5rem; }
    .room-header-card {
      background: linear-gradient(135deg, rgba(59,130,246,0.1), rgba(124,58,237,0.1));
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      padding: 2rem;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .room-header-card h1 { font-size: 1.8rem; margin-bottom: 0.25rem; }
    .room-header-card p { color: var(--text-secondary); font-size: 0.9rem; }
    .connection-badge {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.4rem 0.9rem;
      border-radius: 999px;
      background: rgba(255,255,255,0.06);
      border: 1px solid var(--border);
      font-size: 0.8rem;
      font-weight: 500;
      color: var(--text-muted);
      &.connected { color: var(--success); border-color: rgba(16,185,129,0.3); background: rgba(16,185,129,0.08); }
    }
    .players-section { background: var(--bg-card); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 1.5rem; }
    .players-section h2 { margin-bottom: 1rem; font-size: 1.1rem; }
    .players-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 1rem; }
    .player-slot {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      background: rgba(255,255,255,0.03);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 0.9rem;
      transition: all 0.3s;
    }
    .player-slot.ready { border-color: rgba(16,185,129,0.4); background: rgba(16,185,129,0.06); }
    .player-slot.empty { opacity: 0.4; border-style: dashed; }
    .player-avatar {
      width: 44px; height: 44px; border-radius: 50%;
      background: linear-gradient(135deg, #3b82f6, #7c3aed);
      display: flex; align-items: center; justify-content: center;
      font-size: 1.2rem; font-weight: 800; color: white; flex-shrink: 0;
      transition: all 0.3s;
    }
    .player-avatar.ready-avatar { background: linear-gradient(135deg, #10b981, #059669); box-shadow: 0 0 12px rgba(16,185,129,0.4); }
    .player-avatar.empty-avatar { background: rgba(255,255,255,0.08); color: var(--text-muted); }
    .player-name { font-weight: 600; font-size: 0.95rem; display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
    .player-name.empty-name { color: var(--text-muted); font-weight: 400; }
    .player-status { font-size: 0.78rem; margin-top: 0.2rem; }
    .ready-text { color: #10b981; font-weight: 600; }
    .waiting-text { color: var(--text-muted); }
    .you-badge {
      background: rgba(245,158,11,0.15); color: var(--accent-gold);
      font-size: 0.7rem; padding: 0.1rem 0.4rem; border-radius: 4px; font-weight: 600;
    }
    .host-badge {
      background: rgba(59,130,246,0.15); color: var(--accent-blue);
      font-size: 0.7rem; padding: 0.1rem 0.4rem; border-radius: 4px; font-weight: 600;
    }
    .activity-log {
      background: var(--bg-card); border: 1px solid var(--border);
      border-radius: var(--radius-lg); padding: 1.25rem;
    }
    .activity-log h3 { margin-bottom: 0.75rem; font-size: 1rem; color: var(--text-secondary); }
    .log-entries { display: flex; flex-direction: column; gap: 0.4rem; max-height: 150px; overflow-y: auto; }
    .log-entry { display: flex; gap: 0.75rem; font-size: 0.85rem; }
    .log-time { color: var(--text-muted); flex-shrink: 0; }
    .log-msg { color: var(--text-secondary); }
    .log-empty { color: var(--text-muted); font-size: 0.85rem; font-style: italic; }
    .room-actions { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .btn-ready {
      background: transparent; border: 2px solid var(--accent-gold); color: var(--accent-gold);
      font-weight: 700; padding: 0.75rem 2rem; border-radius: 12px; cursor: pointer;
      transition: all 0.3s; font-size: 1rem;
      &:hover { background: rgba(245,158,11,0.1); transform: translateY(-2px); }
    }
    .btn-ready-active {
      background: linear-gradient(135deg, #10b981, #059669); border: 2px solid #10b981; color: white;
      font-weight: 700; padding: 0.75rem 2rem; border-radius: 12px; cursor: pointer;
      font-size: 1rem; box-shadow: 0 0 20px rgba(16,185,129,0.3);
      &:hover { opacity: 0.9; }
    }
    .ready-info { text-align: center; }
    .ready-bar {
      height: 6px; background: rgba(255,255,255,0.1); border-radius: 3px; overflow: hidden; margin-bottom: 0.5rem;
    }
    .ready-fill {
      height: 100%; background: linear-gradient(90deg, #10b981, #059669); border-radius: 3px;
      transition: width 0.5s ease;
    }
    .ready-count { font-size: 0.85rem; color: var(--text-muted); }
  `]
})
export class GameRoomComponent implements OnInit, OnDestroy {
  room: Room | null = null;
  players: Array<{ userId: number; username: string; isConnected: boolean }> = [];
  readyPlayers = new Set<number>();
  activityLog: Array<{ time: string; message: string }> = [];
  isConnected = false;
  errorMsg = '';
  currentUserId = 0;
  roomId = 0;
  creatorUserId = 0;
  private subs: Subscription[] = [];

  get emptySlots(): number[] {
    const empty = (this.room?.maxPlayers ?? 4) - this.players.length;
    return Array.from({ length: Math.max(0, empty) }, (_, i) => i);
  }

  get isCreator(): boolean {
    return this.currentUserId === this.creatorUserId;
  }

  get readyCount(): number {
    // Don't count creator in ready count
    return [...this.readyPlayers].filter(id => id !== this.creatorUserId).length;
  }

  get readyPercent(): number {
    const nonCreatorCount = this.players.filter(p => p.userId !== this.creatorUserId).length;
    return nonCreatorCount > 0 ? (this.readyCount / nonCreatorCount) * 100 : 0;
  }

  get canStart(): boolean {
    const nonCreators = this.players.filter(p => p.userId !== this.creatorUserId);
    return this.players.length >= 2 && nonCreators.every(p => this.readyPlayers.has(p.userId));
  }

  isRoomCreator(userId: number): boolean {
    return userId === this.creatorUserId;
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private signalR: SignalRService,
    private authService: AuthService,
    private gameService: GameService
  ) { }

  ngOnInit(): void {
    this.currentUserId = this.authService.getUserId();
    this.roomId = +this.route.snapshot.paramMap.get('id')!;

    // Load room data
    this.gameService.getRoom(this.roomId).subscribe({
      next: (r) => {
        this.room = r;
        // Determine room creator from existing players or room data
        if ((r as any).players?.length > 0) {
          this.loadPlayersFromRoom(r);
        }
      },
      error: () => this.router.navigate(['/lobby'])
    });

    this.signalR.startConnection().then(() => {
      this.isConnected = true;
      this.signalR.joinRoom(this.roomId);
      this.log('You joined the room');
    }).catch(() => { this.errorMsg = 'Could not connect to game server.'; });

    this.subs.push(
      this.signalR.isConnected$.subscribe(v => this.isConnected = v),

      this.signalR.roomJoined$.subscribe(room => {
        if (room) {
          this.room = room;
          this.loadPlayersFromRoom(room);
        }
      }),

      this.signalR.playerJoined$.subscribe(({ userId, username, room }) => {
        if (!this.players.find(p => p.userId === userId)) {
          this.players.push({ userId, username, isConnected: true });
        }
        if (room) {
          this.room = room;
          this.loadPlayersFromRoom(room);
        }
        if (userId !== this.currentUserId) {
          this.log(`${username} joined the room`);
          if (this.readyPlayers.has(this.currentUserId)) {
            // Give new player a split second to load before advertising my ready state
            setTimeout(() => this.signalR.playerReady(this.roomId), 500);
          }
        }
      }),

      this.signalR.playerLeft$.subscribe(({ username, userId }) => {
        this.players = this.players.filter(p => p.username !== username);
        this.readyPlayers.delete(userId);
        this.log(`${username} left the room`);
      }),

      this.signalR.playerDisconnected$.subscribe(({ username }) => {
        const p = this.players.find(p => p.username === username);
        if (p) p.isConnected = false;
        this.log(`${username} disconnected`);
      }),

      this.signalR.gameStarted$.subscribe(state => {
        this.router.navigate(['/play', this.roomId], { state: { gameState: state } });
      }),

      this.signalR.error$.subscribe(msg => {
        if (msg.toLowerCase().includes('already in this room')) return;
        this.errorMsg = msg;
      }),

      this.signalR.playerReady$.subscribe(({ userId, username }) => {
        if (!this.readyPlayers.has(userId)) {
          this.readyPlayers.add(userId);
          if (userId !== this.currentUserId) {
            this.log(`${username} is ready!`);
          }
        }
      }),

      this.signalR.playerNotReady$.subscribe(({ userId, username }) => {
        this.readyPlayers.delete(userId);
        if (userId !== this.currentUserId) {
          this.log(`${username} is no longer ready`);
        }
      })
    );
  }

  private loadPlayersFromRoom(room: any): void {
    if (room.players) {
      const roomPlayers = room.players as Array<{ userId: number; username: string; isConnected: boolean }>;
      roomPlayers.forEach(p => {
        if (!this.players.find(ep => ep.userId === p.userId)) {
          this.players.push({ userId: p.userId, username: p.username, isConnected: p.isConnected ?? true });
        }
      });
      // First player in list is the creator (they were auto-added first)
      if (roomPlayers.length > 0 && this.creatorUserId === 0) {
        this.creatorUserId = roomPlayers[0].userId;
      }
    }
    // Creator is always considered "ready"
    if (this.creatorUserId) {
      this.readyPlayers.add(this.creatorUserId);
    }
  }

  toggleReady(): void {
    if (this.readyPlayers.has(this.currentUserId)) {
      this.readyPlayers.delete(this.currentUserId);
      this.log('You are not ready');
      this.signalR.playerNotReady(this.roomId);
    } else {
      this.readyPlayers.add(this.currentUserId);
      this.log('You are ready!');
      this.signalR.playerReady(this.roomId);
    }
  }

  startGame(): void {
    this.signalR.startGame(this.roomId);
  }

  leaveRoom(): void {
    this.signalR.leaveRoom(this.roomId);
    this.gameService.leaveRoom(this.roomId).subscribe();
    this.router.navigate(['/lobby']);
  }

  private log(msg: string): void {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.activityLog.unshift({ time, message: msg });
    if (this.activityLog.length > 50) this.activityLog.pop();
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }
}
