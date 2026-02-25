import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatProgressSpinnerModule],
  template: `
    <div class="auth-page">
      <div class="auth-container">
        <div class="auth-header">
          <div class="auth-logo">🃏</div>
          <h1>Create Account</h1>
          <p>Join the arena and start playing</p>
        </div>

        <div *ngIf="errorMsg" class="alert alert-error mb-2">⚠ {{ errorMsg }}</div>
        <div *ngIf="successMsg" class="alert alert-success mb-2">✓ {{ successMsg }}</div>

        <form (ngSubmit)="onRegister()" class="auth-form">
          <div class="form-group">
            <label class="form-label">Username</label>
            <input class="form-input" type="text" [(ngModel)]="username" name="username"
              placeholder="e.g. CardShark99" required minlength="3" maxlength="50" />
          </div>
          <div class="form-group">
            <label class="form-label">Email</label>
            <input class="form-input" type="email" [(ngModel)]="email" name="email"
              placeholder="you@example.com" required />
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input class="form-input" type="password" [(ngModel)]="password" name="password"
              placeholder="Min. 6 characters" required minlength="6" />
          </div>
          <button type="submit" class="btn btn-primary btn-lg w-full" [disabled]="loading">
            <mat-spinner *ngIf="loading" diameter="18"></mat-spinner>
            {{ loading ? 'Creating account...' : 'Create Account' }}
          </button>
        </form>

        <p class="auth-footer">
          Already have an account?
          <a routerLink="/login" class="link">Sign in</a>
        </p>
      </div>
    </div>
  `,
  styles: [`
    .auth-page {
      min-height: calc(100vh - 64px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2rem;
      position: relative;
      z-index: 1;
    }
    .auth-container {
      width: 100%;
      max-width: 420px;
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      padding: 2.5rem;
      box-shadow: 0 8px 40px rgba(0,0,0,0.5);
    }
    .auth-header { text-align: center; margin-bottom: 2rem; }
    .auth-logo { font-size: 3rem; margin-bottom: 0.75rem; }
    .auth-header h1 { font-size: 1.8rem; margin-bottom: 0.25rem; }
    .auth-header p { color: var(--text-secondary); font-size: 0.9rem; }
    .auth-form { display: flex; flex-direction: column; gap: 1.25rem; }
    .auth-footer {
      text-align: center;
      margin-top: 1.5rem;
      color: var(--text-secondary);
      font-size: 0.9rem;
    }
    .link { color: var(--accent-blue); text-decoration: none; font-weight: 600;
      &:hover { text-decoration: underline; } }
  `]
})
export class RegisterComponent {
  username = '';
  email = '';
  password = '';
  loading = false;
  errorMsg = '';
  successMsg = '';

  constructor(private authService: AuthService, private router: Router) { }

  onRegister(): void {
    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';
    this.authService.register({ username: this.username, email: this.email, password: this.password }).subscribe({
      next: () => {
        this.successMsg = 'Account created! Redirecting...';
        setTimeout(() => this.router.navigate(['/dashboard']), 1000);
      },
      error: (err) => {
        this.errorMsg = err?.error?.message ?? 'Registration failed. Please try again.';
        this.loading = false;
      }
    });
  }
}
