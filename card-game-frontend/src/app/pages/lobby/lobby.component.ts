import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { GameService } from '../../services/game.service';
import { Room } from '../../models/game.model';
import { SignalRService } from '../../services/signalr.service';
import { Subscription } from 'rxjs';

@Component({
    selector: 'app-lobby',
    standalone: true,
    imports: [CommonModule, RouterLink, FormsModule],
    template: `
    <div class="page-container">
      <div class="page-header">
        <h1>🏟 Game Lobby</h1>
        <p>Browse and join available game rooms in real time</p>
      </div>

      <!-- Filter / Refresh -->
      <div class="lobby-toolbar">
        <input class="form-input search-input" [(ngModel)]="searchQuery"
          placeholder="🔍 Search rooms..." />
        <button class="btn btn-secondary" (click)="loadRooms()">🔄 Refresh</button>
        <button class="btn btn-primary" routerLink="/dashboard">➕ Create Room</button>
      </div>

      <!-- Loading -->
      <div *ngIf="loading" class="loading-state">
        <div class="spinner"></div>
        <p>Fetching rooms...</p>
      </div>

      <!-- Empty -->
      <div *ngIf="!loading && filteredRooms.length === 0" class="empty-state">
        <div class="empty-icon">🃏</div>
        <h3>No rooms found</h3>
        <p>Try creating a new game room from the dashboard.</p>
        <button class="btn btn-primary" routerLink="/dashboard">Go to Dashboard</button>
      </div>

      <!-- Room Table -->
      <div class="rooms-table" *ngIf="!loading && filteredRooms.length > 0">
        <div class="table-header">
          <span>Room Name</span>
          <span>Host</span>
          <span>Players</span>
          <span>Status</span>
          <span>Action</span>
        </div>
        <div class="table-row" *ngFor="let room of filteredRooms">
          <span class="room-name-cell">
            <span class="room-icon">🃏</span>
            {{ room.roomName }}
          </span>
          <span class="host-cell">
            <div class="mini-avatar">{{ room.creatorUsername.charAt(0).toUpperCase() }}</div>
            {{ room.creatorUsername }}
          </span>
          <span class="players-cell">
            <div class="progress-bar">
              <div class="progress-fill" [style.width.%]="(room.currentPlayers / room.maxPlayers) * 100"></div>
            </div>
            <span>{{ room.currentPlayers }}/{{ room.maxPlayers }}</span>
          </span>
          <span>
            <span class="badge" [ngClass]="{
              'badge-green': room.status === 'Waiting',
              'badge-blue': room.status === 'InProgress',
              'badge-red': room.status === 'Finished'
            }">{{ room.status }}</span>
          </span>
          <span>
            <button class="btn btn-primary btn-sm"
              [routerLink]="['/room', room.id]"
              [disabled]="room.currentPlayers >= room.maxPlayers || room.status !== 'Waiting'">
              Join
            </button>
          </span>
        </div>
      </div>
    </div>
  `,
    styles: [`
    .page-header { margin-bottom: 1.5rem; }
    .page-header h1 { margin-bottom: 0.25rem; }
    .page-header p { color: var(--text-secondary); }
    .lobby-toolbar {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-bottom: 1.5rem;
      flex-wrap: wrap;
    }
    .search-input { flex: 1; min-width: 220px; max-width: 360px; }
    .rooms-table {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      overflow: hidden;
    }
    .table-header, .table-row {
      display: grid;
      grid-template-columns: 2fr 1.5fr 1.5fr 1fr 1fr;
      align-items: center;
      padding: 0.9rem 1.5rem;
      gap: 1rem;
    }
    .table-header {
      background: rgba(59,130,246,0.06);
      border-bottom: 1px solid var(--border);
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .table-row {
      border-bottom: 1px solid rgba(255,255,255,0.04);
      transition: background 0.2s;
      &:last-child { border-bottom: none; }
      &:hover { background: rgba(59,130,246,0.04); }
    }
    .room-name-cell { display: flex; align-items: center; gap: 0.5rem; font-weight: 600; }
    .room-icon { font-size: 1rem; }
    .host-cell { display: flex; align-items: center; gap: 0.5rem; color: var(--text-secondary); font-size: 0.9rem; }
    .mini-avatar {
      width: 26px; height: 26px; border-radius: 50%;
      background: linear-gradient(135deg, #3b82f6, #7c3aed);
      display: flex; align-items: center; justify-content: center;
      font-size: 0.7rem; font-weight: 700; color: white;
    }
    .players-cell { display: flex; align-items: center; gap: 0.5rem; font-size: 0.9rem; color: var(--text-secondary); }
    .progress-bar {
      width: 60px; height: 4px; background: rgba(255,255,255,0.08);
      border-radius: 2px; overflow: hidden;
    }
    .progress-fill { height: 100%; background: var(--accent-blue); border-radius: 2px; transition: width 0.3s; }
    .loading-state, .empty-state {
      display: flex; flex-direction: column; align-items: center;
      gap: 1rem; padding: 4rem 2rem; color: var(--text-secondary);
    }
    .empty-icon { font-size: 3rem; }
  `]
})
export class LobbyComponent implements OnInit, OnDestroy {
    rooms: Room[] = [];
    loading = false;
    searchQuery = '';
    private sub?: Subscription;

    get filteredRooms(): Room[] {
        if (!this.searchQuery.trim()) return this.rooms;
        const q = this.searchQuery.toLowerCase();
        return this.rooms.filter(r =>
            r.roomName.toLowerCase().includes(q) ||
            r.creatorUsername.toLowerCase().includes(q)
        );
    }

    constructor(private gameService: GameService, private signalR: SignalRService) { }

    ngOnInit(): void { 
      this.loadRooms(); 
      this.signalR.startConnection().then(() => {
        this.sub = this.signalR.roomsUpdated$.subscribe(() => {
          this.loadRooms();
        });
      });
    }

    ngOnDestroy(): void {
      if (this.sub) this.sub.unsubscribe();
    }

    loadRooms(): void {
        this.loading = true;
        this.gameService.getRooms().subscribe({
            next: (r) => { this.rooms = r; this.loading = false; },
            error: () => this.loading = false
        });
    }
}
