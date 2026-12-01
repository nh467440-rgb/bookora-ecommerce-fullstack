using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Bookora.Api.Services;

public record CloudflareChatMessage(
    [property: JsonPropertyName("role")] string Role,
    [property: JsonPropertyName("content")] string Content
);

public interface ICloudflareAiService
{
    Task<string> GenerateChatResponseAsync(
        string systemPrompt,
        string userMessage,
        IEnumerable<CloudflareChatMessage>? history = null,
        CancellationToken ct = default);
}

public sealed class CloudflareAiService : ICloudflareAiService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<CloudflareAiService> _logger;

    public CloudflareAiService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<CloudflareAiService> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task<string> GenerateChatResponseAsync(
        string systemPrompt,
        string userMessage,
        IEnumerable<CloudflareChatMessage>? history = null,
        CancellationToken ct = default)
    {
        var accountId = _configuration["Cloudflare:AccountId"]?.Trim();
        var apiToken = _configuration["Cloudflare:ApiToken"]?.Trim();
        var model = _configuration["Cloudflare:Model"]?.Trim();

        if (string.IsNullOrWhiteSpace(model))
        {
            model = "@cf/meta/llama-3.1-8b-instruct";
        }

        if (string.IsNullOrWhiteSpace(accountId) || string.IsNullOrWhiteSpace(apiToken))
        {
            _logger.LogError("Cloudflare AccountId hoặc ApiToken chưa được cấu hình.");
            throw new InvalidOperationException("Chưa cấu hình tài khoản Cloudflare Workers AI trong appsettings.json.");
        }

        // Tự động chuẩn hóa token nếu người dùng sao chép thiếu dấu gạch dưới 'cfut_'
        if (apiToken.StartsWith("cfut", StringComparison.OrdinalIgnoreCase) && !apiToken.StartsWith("cfut_", StringComparison.OrdinalIgnoreCase))
        {
            apiToken = "cfut_" + apiToken.Substring(4);
        }

        var messages = new List<CloudflareChatMessage>();

        if (!string.IsNullOrWhiteSpace(systemPrompt))
        {
            messages.Add(new CloudflareChatMessage("system", systemPrompt));
        }

        if (history != null)
        {
            foreach (var item in history)
            {
                if (string.IsNullOrWhiteSpace(item.Content)) continue;

                var role = item.Role?.ToLowerInvariant() switch
                {
                    "user" or "nguoidung" or "khachhang" => "user",
                    "assistant" or "bot" or "ai" or "model" => "assistant",
                    "system" => "system",
                    _ => "user"
                };

                messages.Add(new CloudflareChatMessage(role, item.Content));
            }
        }

        if (!string.IsNullOrWhiteSpace(userMessage))
        {
            messages.Add(new CloudflareChatMessage("user", userMessage));
        }

        var endpoint = $"https://api.cloudflare.com/client/v4/accounts/{Uri.EscapeDataString(accountId)}/ai/run/{model}";

        var payload = new
        {
            messages = messages.Select(m => new { role = m.Role, content = m.Content }),
            max_tokens = 1500,
            temperature = 0.5
        };

        var requestJson = JsonSerializer.Serialize(payload);
        using var requestMessage = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = new StringContent(requestJson, Encoding.UTF8, "application/json")
        };
        requestMessage.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiToken);

        _logger.LogInformation("Gửi yêu cầu tới Cloudflare Workers AI (Model: {Model})...", model);

        var response = await _httpClient.SendAsync(requestMessage, ct);
        var responseContent = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            _logger.LogError("Cloudflare AI trả về lỗi HTTP {StatusCode}: {Response}", (int)response.StatusCode, responseContent);
            throw new HttpRequestException($"Cloudflare AI trả về mã lỗi HTTP {(int)response.StatusCode}: {responseContent}");
        }

        using var jsonDoc = JsonDocument.Parse(responseContent);
        var root = jsonDoc.RootElement;

        if (root.TryGetProperty("result", out var resultElement))
        {
            // Trường hợp 1: result.response (chuỗi văn bản trực tiếp từ Workers AI)
            if (resultElement.TryGetProperty("response", out var respProp) && respProp.ValueKind == JsonValueKind.String)
            {
                var text = respProp.GetString();
                if (!string.IsNullOrWhiteSpace(text)) return text.Trim();
            }

            // Trường hợp 2: result.choices[0].message.content (chuẩn OpenAI chat completion)
            if (resultElement.TryGetProperty("choices", out var choicesProp) &&
                choicesProp.ValueKind == JsonValueKind.Array &&
                choicesProp.GetArrayLength() > 0)
            {
                var firstChoice = choicesProp[0];
                if (firstChoice.TryGetProperty("message", out var msgProp) &&
                    msgProp.TryGetProperty("content", out var contentProp) &&
                    contentProp.ValueKind == JsonValueKind.String)
                {
                    var text = contentProp.GetString();
                    if (!string.IsNullOrWhiteSpace(text)) return text.Trim();
                }
            }
        }

        throw new InvalidOperationException("Không nhận diện được nội dung phản hồi từ Cloudflare AI.");
    }
}
