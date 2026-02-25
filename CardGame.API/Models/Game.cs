namespace CardGame.API.Models;

public class Game
{
    public int Id { get; set; }
    public int RoomId { get; set; }
    public DateTime StartTime { get; set; } = DateTime.UtcNow;
    public DateTime? EndTime { get; set; }
    public int? WinnerId { get; set; }

    // Navigation
    public GameRoom Room { get; set; } = null!;
    public User? Winner { get; set; }
    public ICollection<GameMove> Moves { get; set; } = new List<GameMove>();
}
