namespace CardGame.API.Models;

public class User
{
    public int Id { get; set; }
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Navigation
    public ICollection<Player> Players { get; set; } = new List<Player>();
    public ICollection<GameRoom> CreatedRooms { get; set; } = new List<GameRoom>();
    public ICollection<Game> WonGames { get; set; } = new List<Game>();
}
