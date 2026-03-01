import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import { GameService } from '../../services/game.service';
import { Room } from '../../models/game.model';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  template: `
    <div class="page-container">
      <!-- Welcome Hero -->
      <div class="hero-section">
        <div class="hero-content">
          <h1>Welcome, <span class="highlight">{{ username }}</span> 👋</h1>
          <p>Ready to play? Create a room or join an existing game.</p>
          <div class="hero-actions">
            <button class="btn btn-primary btn-lg" routerLink="/lobby">
              🃏 Browse Lobby
            </button>
            <button class="btn btn-secondary btn-lg" (click)="openCreateModal()">
              ➕ Create Room
            </button>
          </div>
        </div>
        <div class="hero-stats">
          <div class="stat-card">
            <div class="stat-value">{{ rooms.length }}</div>
            <div class="stat-label">Active Rooms</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">{{ totalPlayers }}</div>
            <div class="stat-label">Players Online</div>
          </div>
        </div>
      </div>

      <!-- Create Room Modal -->
      <div class="modal-overlay" *ngIf="showCreateModal" (click)="showCreateModal = false">
        <div class="modal" (click)="$event.stopPropagation()">
          <h2>Create New Room</h2>
          <div class="form-group mt-2">
            <label class="form-label">Room Name</label>
            <input class="form-input" [(ngModel)]="newRoomName" placeholder="My Awesome Room" />
          </div>
          <div class="form-group">
            <label class="form-label">Max Players (2–4)</label>
            <select class="form-input" [(ngModel)]="newMaxPlayers">
              <option value="2">2 Players</option>
              <option value="3">3 Players</option>
              <option value="4">4 Players</option>
            </select>
          </div>
          <div *ngIf="createError" class="alert alert-error mt-1">{{ createError }}</div>
          <div class="modal-actions">
            <button class="btn btn-secondary" (click)="showCreateModal = false">Cancel</button>
            <button class="btn btn-primary" (click)="createRoom()">Create Room</button>
          </div>
        </div>
      </div>

      <!-- Recent Rooms -->
      <section class="page-section">
        <div class="section-header">
          <h2>Available Rooms</h2>
          <button class="btn btn-secondary btn-sm" (click)="loadRooms()">🔄 Refresh</button>
        </div>

        <div *ngIf="loading" class="loading-state">
          <div class="spinner"></div>
          <p>Loading rooms...</p>
        </div>

        <div *ngIf="!loading && rooms.length === 0" class="empty-state">
          <div class="empty-icon">🃏</div>
          <h3>No rooms available</h3>
          <p>Be the first to create a game room!</p>
          <button class="btn btn-primary" (click)="openCreateModal()">Create Room</button>
        </div>

        <div class="rooms-grid" *ngIf="!loading && rooms.length > 0">
          <div class="room-card" *ngFor="let room of rooms">
            <div class="room-header">
              <span class="room-name">{{ room.roomName }}</span>
              <span class="badge badge-green">{{ room.status }}</span>
            </div>
            <div class="room-meta">
              <span>👑 {{ room.creatorUsername }}</span>
              <span>👥 {{ room.currentPlayers }}/{{ room.maxPlayers }}</span>
            </div>
            <div class="room-footer">
              <div class="player-pips">
                <span class="pip filled" *ngFor="let i of range(room.currentPlayers)"></span>
                <span class="pip" *ngFor="let i of range(room.maxPlayers - room.currentPlayers)"></span>
              </div>
              <button class="btn btn-primary btn-sm"
                [routerLink]="['/room', room.id]"
                [disabled]="room.currentPlayers >= room.maxPlayers">
                Join
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .hero-section {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 2rem;
      background: linear-gradient(135deg, rgba(59,130,246,0.1), rgba(124,58,237,0.1));
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      padding: 2.5rem;
      margin-bottom: 2rem;
    }
    .hero-content h1 { font-size: 2rem; margin-bottom: 0.5rem; }
    .hero-content p { color: var(--text-secondary); margin-bottom: 1.5rem; }
    .highlight { background: linear-gradient(135deg, #3b82f6, #7c3aed); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    .hero-actions { display: flex; gap: 1rem; flex-wrap: wrap; }
    .hero-stats { display: flex; gap: 1.5rem; }
    .stat-card {
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 1.25rem 2rem;
      text-align: center;
    }
    .stat-value { font-size: 2rem; font-weight: 800; color: var(--accent-blue); font-family: 'Poppins', sans-serif; }
    .stat-label { font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 1.25rem; }
    .rooms-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem; }
    .room-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 1.25rem;
      transition: all 0.25s;
      &:hover { border-color: var(--border-hover); transform: translateY(-2px); box-shadow: var(--shadow-card); }
    }
    .room-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.75rem; }
    .room-name { font-weight: 700; font-size: 1rem; color: var(--text-primary); }
    .room-meta { display: flex; gap: 1rem; color: var(--text-secondary); font-size: 0.85rem; margin-bottom: 1rem; }
    .room-footer { display: flex; align-items: center; justify-content: space-between; }
    .player-pips { display: flex; gap: 4px; }
    .pip { width: 10px; height: 10px; border-radius: 50%; background: rgba(255,255,255,0.1); border: 1px solid var(--border); }
    .pip.filled { background: var(--accent-blue); border-color: var(--accent-blue); box-shadow: 0 0 6px rgba(59,130,246,0.5); }
    .loading-state, .empty-state { display: flex; flex-direction: column; align-items: center; gap: 1rem; padding: 4rem 2rem; color: var(--text-secondary); }
    .empty-icon { font-size: 3rem; }
    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.7); backdrop-filter: blur(4px);
      z-index: 2000; display: flex; align-items: center; justify-content: center;
    }
    .modal {
      background: var(--bg-card); border: 1px solid var(--border-hover);
      border-radius: var(--radius-xl); padding: 2rem; width: 100%; max-width: 420px;
      display: flex; flex-direction: column; gap: 1rem;
    }
    .modal-actions { display: flex; gap: 1rem; justify-content: flex-end; margin-top: 0.5rem; }
  `]
})
export class DashboardComponent implements OnInit {
  rooms: Room[] = [];
  loading = false;
  showCreateModal = false;
  newRoomName = '';
  newMaxPlayers = 4;
  createError = '';
  username = '';

  get totalPlayers(): number {
    return this.rooms.reduce((sum, r) => sum + r.currentPlayers, 0);
  }

  constructor(
    private authService: AuthService,
    private gameService: GameService,
    private router: Router
  ) { }

  ngOnInit(): void {
    this.username = this.authService.getUsername();
    this.loadRooms();
  }

  loadRooms(): void {
    this.loading = true;
    this.gameService.getRooms().subscribe({
      next: (r) => { this.rooms = r; this.loading = false; },
      error: () => this.loading = false
    });
  }

  openCreateModal(): void {
    this.showCreateModal = true;
    this.newRoomName = '';
    this.createError = '';
  }

  createRoom(): void {
    if (!this.newRoomName.trim()) { this.createError = 'Room name is required.'; return; }
    this.gameService.createRoom(this.newRoomName.trim(), +this.newMaxPlayers).subscribe({
      next: (room) => {
        this.showCreateModal = false;
        this.router.navigate(['/room', room.id]);
      },
      error: (err) => { this.createError = err?.error?.message ?? 'Failed to create room.'; }
    });
  }

  range(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }
}
