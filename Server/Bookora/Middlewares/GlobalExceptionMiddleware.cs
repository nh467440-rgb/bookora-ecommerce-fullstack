using System.Net;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Bookora.Middlewares
{
    public class GlobalExceptionMiddleware
    {
        private readonly RequestDelegate _next;
        private readonly ILogger<GlobalExceptionMiddleware> _logger;

        public GlobalExceptionMiddleware(RequestDelegate next, ILogger<GlobalExceptionMiddleware> logger)
        {
            _next = next;
            _logger = logger;
        }

        public async Task InvokeAsync(HttpContext context)
        {
            try
            {
                await _next(context);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[GlobalExceptionMiddleware] Lỗi máy chủ tại {Method} {Path}: {Message}", context.Request.Method, context.Request.Path, ex.Message);
                await HandleExceptionAsync(context, ex);
            }
        }

        private static async Task HandleExceptionAsync(HttpContext context, Exception exception)
        {
            context.Response.ContentType = "application/json; charset=utf-8";

            var statusCode = HttpStatusCode.InternalServerError;
            string errorCode = "INTERNAL_SERVER_ERROR";
            string friendlyMessage = "Hệ thống đang gặp sự cố gián đoạn tạm thời. Đội ngũ kỹ thuật đã ghi nhận và đang xử lý, vui lòng thử lại sau ít phút.";

            if (exception is UnauthorizedAccessException)
            {
                statusCode = HttpStatusCode.Forbidden;
                errorCode = "FORBIDDEN";
                friendlyMessage = "Bạn không có quyền thực hiện thao tác hoặc xem dữ liệu này.";
            }
            else if (exception is ArgumentException || exception is FormatException)
            {
                statusCode = HttpStatusCode.BadRequest;
                errorCode = "BAD_REQUEST";
                friendlyMessage = !string.IsNullOrWhiteSpace(exception.Message) && !exception.Message.Contains("System.")
                    ? exception.Message
                    : "Dữ liệu yêu cầu không hợp lệ hoặc sai định dạng. Vui lòng kiểm tra lại.";
            }
            else if (exception is DbUpdateException dbUpdateEx)
            {
                statusCode = HttpStatusCode.BadRequest;
                var innerSql = dbUpdateEx.InnerException as SqlException;
                if (innerSql != null)
                {
                    // Lỗi 547: Xung đột khóa ngoại (Foreign Key Constraint)
                    if (innerSql.Number == 547)
                    {
                        errorCode = "DB_CONSTRAINT_VIOLATION";
                        friendlyMessage = "Thao tác không thể thực hiện do dữ liệu này đang được liên kết với các bản ghi khác trong hệ thống.";
                    }
                    // Lỗi 2601 hoặc 2627: Trùng lặp khóa duy nhất (Unique / Primary Key Constraint)
                    else if (innerSql.Number == 2601 || innerSql.Number == 2627)
                    {
                        errorCode = "DUPLICATE_DATA";
                        friendlyMessage = "Dữ liệu này đã tồn tại trong hệ thống. Vui lòng kiểm tra và tránh nhập trùng lặp.";
                    }
                    // Lỗi -2: Timeout truy vấn
                    else if (innerSql.Number == -2 || innerSql.Number == 121)
                    {
                        errorCode = "DB_TIMEOUT";
                        friendlyMessage = "Hệ thống cơ sở dữ liệu phản hồi chậm hoặc đang quá tải. Vui lòng thử lại sau giây lát.";
                    }
                    else
                    {
                        errorCode = "DB_ERROR";
                        friendlyMessage = "Đã xảy ra lỗi khi lưu dữ liệu vào hệ thống. Vui lòng thử lại sau.";
                    }
                }
                else
                {
                    errorCode = "DB_UPDATE_ERROR";
                    friendlyMessage = "Không thể cập nhật dữ liệu do có ràng buộc thông tin không hợp lệ.";
                }
            }
            else if (exception is SqlException)
            {
                statusCode = HttpStatusCode.ServiceUnavailable;
                errorCode = "DB_CONNECTION_ERROR";
                friendlyMessage = "Không thể kết nối đến máy chủ cơ sở dữ liệu. Vui lòng kiểm tra lại kết nối mạng hoặc thử lại sau.";
            }
            else if (exception is InvalidOperationException invalidOpEx)
            {
                if (!string.IsNullOrWhiteSpace(invalidOpEx.Message) && !invalidOpEx.Message.Contains("System.") && !invalidOpEx.Message.Contains("at "))
                {
                    statusCode = HttpStatusCode.BadRequest;
                    errorCode = "OPERATION_INVALID";
                    friendlyMessage = invalidOpEx.Message;
                }
            }

            context.Response.StatusCode = (int)statusCode;

            var responsePayload = new Dictionary<string, object?>
            {
                ["Success"] = false,
                ["success"] = false,
                ["Message"] = $"{friendlyMessage} (Chi tiết: {exception.Message})",
                ["message"] = $"{friendlyMessage} (Chi tiết: {exception.Message})",
                ["Code"] = errorCode,
                ["code"] = errorCode,
                ["Data"] = null,
                ["data"] = null
            };

            var options = new JsonSerializerOptions
            {
                PropertyNamingPolicy = null,
                WriteIndented = false
            };

            await context.Response.WriteAsync(JsonSerializer.Serialize(responsePayload, options));
        }
    }
}
