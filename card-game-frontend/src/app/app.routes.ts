import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
    { path: '', redirectTo: '/login', pathMatch: 'full' },
    {
        path: 'login',
        loadComponent: () => import('./pages/login/login.component').then(m => m.LoginComponent)
    },
    {
        path: 'register',
        loadComponent: () => import('./pages/register/register.component').then(m => m.RegisterComponent)
    },
    {
        path: 'dashboard',
        loadComponent: () => import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent),
        canActivate: [authGuard]
    },
    {
        path: 'lobby',
        loadComponent: () => import('./pages/lobby/lobby.component').then(m => m.LobbyComponent),
        canActivate: [authGuard]
    },
    {
        path: 'room/:id',
        loadComponent: () => import('./pages/game-room/game-room.component').then(m => m.GameRoomComponent),
        canActivate: [authGuard]
    },
    {
        path: 'play/:id',
        loadComponent: () => import('./pages/gameplay/gameplay.component').then(m => m.GameplayComponent),
        canActivate: [authGuard]
    },
    { path: '**', redirectTo: '/login' }
];
