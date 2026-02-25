namespace CardGame.API.Models;

public class Player
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int RoomId { get; set; }
    public string? ConnectionId { get; set; }
    public bool IsConnected { get; set; } = true;
    public DateTime JoinedAt { get; set; } = DateTime.UtcNow;

    // Navigation
    public User User { get; set; } = null!;
    public GameRoom Room { get; set; } = null!;
    public ICollection<GameMove> GameMoves { get; set; } = new List<GameMove>();
}
