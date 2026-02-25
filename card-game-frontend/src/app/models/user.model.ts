export interface User {
    id: number;
    username: string;
    email: string;
}

export interface AuthResponse {
    token: string;
    username: string;
    userId: number;
    expiresAt: string;
}

export interface LoginRequest {
    email: string;
    password: string;
}

export interface RegisterRequest {
    username: string;
    email: string;
    password: string;
}
