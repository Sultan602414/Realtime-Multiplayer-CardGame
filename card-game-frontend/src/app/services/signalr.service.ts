import { Injectable } from '@angular/core';
import * as signalR from '@microsoft/signalr';
import { BehaviorSubject, Subject } from 'rxjs';
import { GameState, Room, CardPlayedEvent } from '../models/game.model';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SignalRService {
    public hubConnection!: signalR.HubConnection;

    // Connection state
    isConnected$ = new BehaviorSubject<boolean>(false);

    // Room events
    roomCreated$ = new Subject<Room>();
    roomJoined$ = new Subject<Room>();
    playerJoined$ = new Subject<{ userId: number; username: string; room: Room }>();
    playerLeft$ = new Subject<{ userId: number; username: string }>();
    playerLeftGame$ = new Subject<any>();
    playerDisconnected$ = new Subject<{ userId: number; username: string }>();
    playerReady$ = new Subject<{ userId: number; username: string }>();
    playerNotReady$ = new Subject<{ userId: number; username: string }>();
    roomsUpdated$ = new Subject<void>();

    // Game events
    gameStarted$ = new Subject<GameState>();
    cardPlayed$ = new Subject<CardPlayedEvent>();
    handUpdated$ = new Subject<string[]>();
    gameOver$ = new Subject<{ winnerUserId: number; winnerUsername: string }>();

    // Chat
    chatMessage$ = new Subject<{ userId: number; username: string; message: string; timestamp: string }>();

    // Errors
    error$ = new Subject<string>();

    constructor(private authService: AuthService) { }

    startConnection(): Promise<void> {
        if (this.hubConnection?.state === signalR.HubConnectionState.Connected) {
            return Promise.resolve();
        }

        const token = this.authService.getToken();

        this.hubConnection = new signalR.HubConnectionBuilder()
            .withUrl(`${environment.hubUrl}/game`, {
                accessTokenFactory: () => token ?? ''
            })
            .withAutomaticReconnect()
            .configureLogging(signalR.LogLevel.Warning)
            .build();

        this.registerHandlers();

        return this.hubConnection.start().then(() => {
            this.isConnected$.next(true);
            console.log('SignalR connected.');
        });
    }

    stopConnection(): Promise<void> {
        this.isConnected$.next(false);
        return this.hubConnection?.stop() ?? Promise.resolve();
    }

    // ── Invoke methods ──────────────────────────────────────────────────────────

    createRoom(roomName: string, maxPlayers: number) {
        return this.hubConnection.invoke('CreateRoom', roomName, maxPlayers);
    }

    joinRoom(roomId: number) {
        return this.hubConnection.invoke('JoinRoom', roomId);
    }

    leaveRoom(roomId: number) {
        return this.hubConnection.invoke('LeaveRoom', roomId);
    }

    startGame(roomId: number) {
        return this.hubConnection.invoke('StartGame', roomId);
    }

    playCard(roomId: number, card: string) {
        return this.hubConnection.invoke('PlayCard', roomId, card);
    }

    endGame(gameId: number, winnerId: number) {
        return this.hubConnection.invoke('EndGame', gameId, winnerId);
    }

    playerReady(roomId: number) {
        return this.hubConnection.invoke('PlayerReady', roomId);
    }

    playerNotReady(roomId: number) {
        return this.hubConnection.invoke('PlayerNotReady', roomId);
    }

    sendChatMessage(roomId: number, message: string) {
        return this.hubConnection.invoke('SendChatMessage', roomId, message);
    }

    // ── Register handlers ───────────────────────────────────────────────────────

    private registerHandlers(): void {
        this.hubConnection.onreconnecting(() => this.isConnected$.next(false));
        this.hubConnection.onreconnected(() => this.isConnected$.next(true));
        this.hubConnection.onclose(() => this.isConnected$.next(false));

        this.hubConnection.on('RoomCreated', (room: Room) => this.roomCreated$.next(room));
        this.hubConnection.on('RoomJoined', (room: Room) => this.roomJoined$.next(room));
        this.hubConnection.on('PlayerJoined', (data: any) => this.playerJoined$.next(data));
        this.hubConnection.on('PlayerLeft', (data: any) => this.playerLeft$.next(data));
        this.hubConnection.on('PlayerDisconnected', (data: any) => this.playerDisconnected$.next(data));
        this.hubConnection.on('GameStarted', (state: GameState) => this.gameStarted$.next(state));
        this.hubConnection.on('CardPlayed', (event: CardPlayedEvent) => this.cardPlayed$.next(event));
        this.hubConnection.on('HandUpdated', (hand: string[]) => this.handUpdated$.next(hand));
        this.hubConnection.on('GameOver', (data: any) => this.gameOver$.next(data));
        this.hubConnection.on('Error', (msg: string) => this.error$.next(msg));
        this.hubConnection.on('PlayerReady', (data: any) => this.playerReady$.next(data));
        this.hubConnection.on('PlayerNotReady', (data: any) => this.playerNotReady$.next(data));
        this.hubConnection.on('ChatMessage', (data: any) => this.chatMessage$.next(data));
        this.hubConnection.on('PlayerLeftGame', (data: any) => this.playerLeftGame$.next(data));
        this.hubConnection.on('RoomsUpdated', () => this.roomsUpdated$.next());
    }
}
