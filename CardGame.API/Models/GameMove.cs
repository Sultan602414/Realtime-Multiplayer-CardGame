namespace CardGame.API.Models;

public class GameMove
{
    public int Id { get; set; }
    public int GameId { get; set; }
    public int PlayerId { get; set; }
    public string CardPlayed { get; set; } = string.Empty;
    public DateTime MoveTime { get; set; } = DateTime.UtcNow;

    // Navigation
    public Game Game { get; set; } = null!;
    public Player Player { get; set; } = null!;
}
