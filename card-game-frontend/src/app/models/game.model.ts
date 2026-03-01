export interface Room {
    id: number;
    roomName: string;
    creatorUsername: string;
    currentPlayers: number;
    maxPlayers: number;
    status: string;
    createdAt: string;
}

export interface GameState {
    gameId: number;
    roomId: number;
    players: PlayerState[];
    currentTurnUserId: number;
    currentTurnUsername: string;
    playedCards: string[];
    winnerUserId?: number;
    winnerUsername?: string;
    isGameOver: boolean;
    yourHand?: string[];
    scores?: { [userId: number]: number };
    currentTrickCards?: string[];
    lastTrickWinner?: string;
    lastTrickResult?: string;
}

export interface PlayerState {
    userId: number;
    username: string;
    cardsRemaining: number;
    isConnected: boolean;
}

export interface CardPlayedEvent {
    gameId: number;
    roomId: number;
    currentTurnUserId: number;
    currentTurnUsername: string;
    playedCards: string[];
    isGameOver: boolean;
    winnerUserId?: number;
    winnerUsername?: string;
    cardPlayedBy: number;
    cardPlayedByName: string;
    cardPlayed: string;
    players: PlayerState[];
    scores?: { [userId: number]: number };
    currentTrickCards?: string[];
    lastTrickWinner?: string;
    lastTrickResult?: string;
}
