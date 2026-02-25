namespace CardGame.API.Models;

public class GameRoom
{
    public int Id { get; set; }
    public string RoomName { get; set; } = string.Empty;
    public int CreatedBy { get; set; }
    public RoomStatus Status { get; set; } = RoomStatus.Waiting;
    public int MaxPlayers { get; set; } = 4;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Navigation
    public User Creator { get; set; } = null!;
    public ICollection<Player> Players { get; set; } = new List<Player>();
    public ICollection<Game> Games { get; set; } = new List<Game>();
}

public enum RoomStatus
{
    Waiting,
    InProgress,
    Finished
}
