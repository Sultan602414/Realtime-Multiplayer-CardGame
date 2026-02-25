import { Component, computed } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { AuthService } from '../../services/auth.service';

@Component({
    selector: 'app-navbar',
    standalone: true,
    imports: [CommonModule, RouterLink, MatButtonModule, MatIconModule, MatMenuModule],
    template: `
    <nav class="navbar">
      <div class="navbar-brand" routerLink="/dashboard">
        <span class="logo-icon">🃏</span>
        <span class="logo-text">CardGame<span class="logo-accent">Pro</span></span>
      </div>
      <div class="navbar-center" *ngIf="isLoggedIn()">
        <a routerLink="/dashboard" class="nav-link">Dashboard</a>
        <a routerLink="/lobby" class="nav-link">Lobby</a>
      </div>
      <div class="navbar-end">
        <ng-container *ngIf="isLoggedIn(); else guestLinks">
          <div class="user-info">
            <div class="avatar">{{ userInitial() }}</div>
            <span class="username">{{ username() }}</span>
          </div>
          <button mat-button class="logout-btn" (click)="logout()">
            <mat-icon>logout</mat-icon> Logout
          </button>
        </ng-container>
        <ng-template #guestLinks>
          <a routerLink="/login" class="nav-link">Login</a>
          <a routerLink="/register" class="btn-primary">Register</a>
        </ng-template>
      </div>
    </nav>
  `,
    styles: [`
    .navbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 2rem;
      height: 64px;
      background: rgba(11,15,26,0.95);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid rgba(59,130,246,0.2);
      position: sticky;
      top: 0;
      z-index: 1000;
    }
    .navbar-brand {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      cursor: pointer;
      text-decoration: none;
    }
    .logo-icon { font-size: 1.8rem; }
    .logo-text {
      font-size: 1.3rem;
      font-weight: 700;
      color: #e2e8f0;
      font-family: 'Poppins', sans-serif;
    }
    .logo-accent { color: #3b82f6; }
    .navbar-center { display: flex; gap: 2rem; }
    .nav-link {
      color: #94a3b8;
      text-decoration: none;
      font-size: 0.9rem;
      font-weight: 500;
      transition: color 0.2s;
      &:hover { color: #3b82f6; }
    }
    .navbar-end { display: flex; align-items: center; gap: 1rem; }
    .user-info { display: flex; align-items: center; gap: 0.75rem; }
    .avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: linear-gradient(135deg, #3b82f6, #7c3aed);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      color: white;
      font-size: 0.9rem;
    }
    .username { color: #e2e8f0; font-weight: 500; font-size: 0.9rem; }
    .logout-btn { color: #94a3b8 !important; font-size: 0.85rem !important; }
    .logout-btn:hover { color: #f87171 !important; }
    .btn-primary {
      background: linear-gradient(135deg, #3b82f6, #7c3aed);
      color: white;
      padding: 0.4rem 1.1rem;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.85rem;
      text-decoration: none;
      transition: opacity 0.2s, transform 0.1s;
      &:hover { opacity: 0.9; transform: translateY(-1px); }
    }
  `]
})
export class NavbarComponent {
    constructor(private authService: AuthService, private router: Router) { }

    isLoggedIn = computed(() => !!this.authService.currentUser());
    username = computed(() => this.authService.getUsername());
    userInitial = computed(() => this.authService.getUsername().charAt(0).toUpperCase());

    logout(): void {
        this.authService.logout();
    }
}
