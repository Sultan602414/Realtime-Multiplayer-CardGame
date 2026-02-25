using CardGame.API.Services.Interfaces;
using Newtonsoft.Json;
using StackExchange.Redis;

namespace CardGame.API.Services;

public class RedisService : IRedisService
{
    private readonly IDatabase? _db;
    private readonly ILogger<RedisService> _logger;

    public RedisService(IConnectionMultiplexer redis, ILogger<RedisService> logger)
    {
        _logger = logger;
        try {
            if (redis != null) {
                _db = redis.GetDatabase();
            } else {
                _logger.LogWarning("Redis connection is null.");
            }
        } catch {
            _logger.LogError("Redis database is not available.");
        }
    }

    private bool IsReady => _db != null;

    public async Task SetAsync<T>(string key, T value, TimeSpan? expiry = null)
    {
        if (!IsReady) return;
        var json = JsonConvert.SerializeObject(value);
        await _db!.StringSetAsync(key, json, expiry);
    }

    public async Task<T?> GetAsync<T>(string key)
    {
        if (!IsReady) return default;
        var value = await _db!.StringGetAsync(key);
        if (!value.HasValue) return default;
        return JsonConvert.DeserializeObject<T>(value!);
    }

    public async Task DeleteAsync(string key) { if (IsReady) await _db!.KeyDeleteAsync(key); }

    public async Task<bool> ExistsAsync(string key) => IsReady && await _db!.KeyExistsAsync(key);

    public async Task SetHashAsync(string key, string field, string value) { if (IsReady) await _db!.HashSetAsync(key, field, value); }

    public async Task<string?> GetHashAsync(string key, string field)
    {
        if (!IsReady) return null;
        var value = await _db!.HashGetAsync(key, field);
        return value.HasValue ? value.ToString() : null;
    }

    public async Task DeleteHashAsync(string key, string field) { if (IsReady) await _db!.HashDeleteAsync(key, field); }

    public async Task<Dictionary<string, string>> GetAllHashAsync(string key)
    {
        if (!IsReady) return new Dictionary<string, string>();
        var entries = await _db!.HashGetAllAsync(key);
        return entries.ToDictionary(e => e.Name.ToString(), e => e.Value.ToString());
    }
}
