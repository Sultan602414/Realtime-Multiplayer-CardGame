using System.Security.Claims;
using CardGame.API.DTOs.Game;
using CardGame.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CardGame.API.Controllers;

[ApiController]
[Route("api/rooms")]
[Authorize]
public class GameRoomsController : ControllerBase
{
    private readonly IGameRoomService _roomService;
    private readonly ILogger<GameRoomsController> _logger;

    public GameRoomsController(IGameRoomService roomService, ILogger<GameRoomsController> logger)
    {
        _roomService = roomService;
        _logger = logger;
    }

    private int GetCurrentUserId() =>
        int.Parse(User.FindFirst(ClaimTypes.NameIdentifier)!.Value);

    /// <summary>Get all available rooms</summary>
    [HttpGet]
    [ProducesResponseType(typeof(List<RoomDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetRooms()
    {
        var rooms = await _roomService.GetAvailableRoomsAsync();
        return Ok(rooms);
    }

    /// <summary>Get a specific room by ID</summary>
    [HttpGet("{id}")]
    [ProducesResponseType(typeof(RoomDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetRoom(int id)
    {
        var room = await _roomService.GetRoomAsync(id);
        return room == null ? NotFound() : Ok(room);
    }

    /// <summary>Create a new game room</summary>
    [HttpPost]
    [ProducesResponseType(typeof(RoomDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateRoom([FromBody] CreateRoomDto dto)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var room = await _roomService.CreateRoomAsync(dto, GetCurrentUserId());
        return CreatedAtAction(nameof(GetRoom), new { id = room.Id }, room);
    }

    /// <summary>Join an existing game room</summary>
    [HttpPost("join")]
    [ProducesResponseType(typeof(RoomDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> JoinRoom([FromBody] JoinRoomDto dto)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var room = await _roomService.JoinRoomAsync(dto, GetCurrentUserId());
        return Ok(room);
    }

    /// <summary>Leave a game room</summary>
    [HttpDelete("{id}/leave")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> LeaveRoom(int id)
    {
        await _roomService.LeaveRoomAsync(id, GetCurrentUserId());
        return NoContent();
    }
}
