import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { AuthResponse, LoginRequest, RegisterRequest } from '../models/user.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
    private readonly apiUrl = `${environment.apiUrl}/auth`;

    currentUser = signal<{ userId: number; username: string } | null>(null);

    constructor(private http: HttpClient, private router: Router) {
        this.loadUserFromStorage();
    }

    private isTokenExpired(): boolean {
        const token = localStorage.getItem('token');
        if (!token) return true;
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            return (payload.exp * 1000) < Date.now();
        } catch {
            return true;
        }
    }

    register(data: RegisterRequest): Observable<AuthResponse> {
        return this.http.post<AuthResponse>(`${this.apiUrl}/register`, data).pipe(
            tap(res => this.storeAuth(res))
        );
    }

    login(data: LoginRequest): Observable<AuthResponse> {
        return this.http.post<AuthResponse>(`${this.apiUrl}/login`, data).pipe(
            tap(res => this.storeAuth(res))
        );
    }

    logout(): void {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        this.currentUser.set(null);
        this.router.navigate(['/login']);
    }

    isLoggedIn(): boolean {
        return !!localStorage.getItem('token');
    }

    getToken(): string | null {
        return localStorage.getItem('token');
    }

    getUserId(): number {
        const user = this.currentUser();
        return user?.userId ?? 0;
    }

    getUsername(): string {
        return this.currentUser()?.username ?? '';
    }

    private storeAuth(res: AuthResponse): void {
        localStorage.setItem('token', res.token);
        localStorage.setItem('user', JSON.stringify({ userId: res.userId, username: res.username }));
        this.currentUser.set({ userId: res.userId, username: res.username });
    }

    private loadUserFromStorage(): void {
        if (this.isTokenExpired()) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            this.currentUser.set(null);
            return;
        }
        const stored = localStorage.getItem('user');
        if (stored) {
            this.currentUser.set(JSON.parse(stored));
        }
    }
}
