using CardGame.API.Models;

namespace CardGame.API.DTOs.Game;

public class CreateRoomDto
{
    public string RoomName { get; set; } = string.Empty;
    public int MaxPlayers { get; set; } = 4;
}

public class JoinRoomDto
{
    public int RoomId { get; set; }
}

public class RoomDto
{
    public int Id { get; set; }
    public string RoomName { get; set; } = string.Empty;
    public string CreatorUsername { get; set; } = string.Empty;
    public int CurrentPlayers { get; set; }
    public int MaxPlayers { get; set; }
    public string Status { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public List<RoomPlayerDto> Players { get; set; } = new();
}

public class RoomPlayerDto
{
    public int UserId { get; set; }
    public string Username { get; set; } = string.Empty;
    public bool IsConnected { get; set; }
}

public class GameStateDto
{
    public int GameId { get; set; }
    public int RoomId { get; set; }
    public List<PlayerStateDto> Players { get; set; } = new();
    public int CurrentTurnUserId { get; set; }
    public string CurrentTurnUsername { get; set; } = string.Empty;
    public List<string> PlayedCards { get; set; } = new();
    public int? WinnerUserId { get; set; }
    public string? WinnerUsername { get; set; }
    public bool IsGameOver { get; set; }
    public Dictionary<int, int> Scores { get; set; } = new();
    public List<string> CurrentTrickCards { get; set; } = new();
    public List<int> TrickPlayerIds { get; set; } = new();
    public string? LastTrickWinner { get; set; }
    public string? LastTrickResult { get; set; }
    public List<string> RevealedTrickCards { get; set; } = new();
    public List<int> RevealedTrickPlayerIds { get; set; } = new();
}

public class PlayerStateDto
{
    public int UserId { get; set; }
    public string Username { get; set; } = string.Empty;
    public List<string> Hand { get; set; } = new();
    public int CardsRemaining { get; set; }
    public bool IsConnected { get; set; }
}

public class PlayCardDto
{
    public string Card { get; set; } = string.Empty;
    public int RoomId { get; set; }
}
