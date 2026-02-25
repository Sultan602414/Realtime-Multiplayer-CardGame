import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Room } from '../models/game.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class GameService {
    private readonly apiUrl = `${environment.apiUrl}/rooms`;

    constructor(private http: HttpClient) { }

    getRooms(): Observable<Room[]> {
        return this.http.get<Room[]>(this.apiUrl);
    }

    getRoom(id: number): Observable<Room> {
        return this.http.get<Room>(`${this.apiUrl}/${id}`);
    }

    createRoom(roomName: string, maxPlayers: number): Observable<Room> {
        return this.http.post<Room>(this.apiUrl, { roomName, maxPlayers });
    }

    joinRoom(roomId: number): Observable<Room> {
        return this.http.post<Room>(`${this.apiUrl}/join`, { roomId });
    }

    leaveRoom(roomId: number): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/${roomId}/leave`);
    }
}
