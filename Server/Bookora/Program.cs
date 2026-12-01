using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Middlewares;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Http.Features;

var builder = WebApplication.CreateBuilder(args);

// Cấu hình dung lượng tải file lên tới 100MB (Tránh lỗi 413 Payload Too Large)
builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 104857600;
    options.ValueLengthLimit = 104857600;
    options.MultipartHeadersLengthLimit = 104857600;
});

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 104857600;
});

// ============================================================
// 1. CẤU HÌNH CORS (Bắt buộc cho React và Token)
// ============================================================
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowReactApp", policy =>
    {
        policy.SetIsOriginAllowed(origin => true) // Cho phép tất cả các cổng của React (3000, 5173, ...)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials(); // Bắt buộc để truyền Token/Cookies
    });
});

// ============================================================
// 2. KẾT NỐI DATABASE & DỊCH VỤ PHỤ TRỢ (SQL Server & JWT)
// ============================================================
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(
        Bookora.Api.Data.DatabaseService.ResolveConnectionString(builder.Configuration)
    )
);

builder.Services.AddHttpClient();
builder.Services.AddHttpClient<Bookora.Api.Services.ICloudflareAiService, Bookora.Api.Services.CloudflareAiService>();
builder.Services.AddScoped<Bookora.Api.Data.DatabaseService>();
builder.Services.AddScoped<Bookora.Api.Services.TokenService>();
builder.Services.AddScoped<Bookora.Api.Services.EmailService>();
builder.Services.AddScoped<Bookora.Services.IWalletService, Bookora.Services.WalletService>();
builder.Services.AddScoped<Bookora.Services.IAuditService, Bookora.Services.AuditService>();
builder.Services.AddScoped<Bookora.Services.IVoucherFundService, Bookora.Services.VoucherFundService>();

// Đăng ký dịch vụ Background Service tự động hủy đơn quá hạn thanh toán 48 giờ (2 ngày)
builder.Services.AddHostedService<Bookora.Services.OrderPaymentTimeoutService>();

// Cấu hình Authentication xác thực Token Bearer
builder.Services.AddAuthentication("Bearer")
    .AddScheme<Microsoft.AspNetCore.Authentication.AuthenticationSchemeOptions, Bookora.Api.Services.JwtAuthHandler>("Bearer", null);

// ============================================================
// 3. THÊM CONTROLLER & CẤU HÌNH JSON (PascalCase & Bỏ lặp Cycle)
// ============================================================
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        // Giữ nguyên PascalCase như thiết kế SQL và UI của Bookora
        options.JsonSerializerOptions.PropertyNamingPolicy = null;
        // Cho phép nhận cả camelCase và PascalCase từ React frontend
        options.JsonSerializerOptions.PropertyNameCaseInsensitive = true;
        // Tránh vòng lặp tham chiếu tuần hoàn
        options.JsonSerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles;
        options.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
    });

// Swagger để test API trực quan
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.ResolveConflictingActions(apiDescriptions => apiDescriptions.First());
    options.CustomSchemaIds(type => type.FullName?.Replace('+', '.') ?? type.Name);
});

var app = builder.Build();

// ============================================================
// 4. KHỞI TẠO DỮ LIỆU SEED (Nếu database trống)
// ============================================================
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    try
    {
        var context = services.GetRequiredService<AppDbContext>();
        DbInitializer.Initialize(context);
    }
    catch (Exception ex)
    {
        var logger = services.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "Đã xảy ra lỗi trong quá trình khởi tạo dữ liệu mẫu (Seeder).");
    }
}

// ============================================================
// 5. CẤU HÌNH MIDDLEWARE PIPELINE & THƯ MỤC LƯU ẢNH (UPLOADS)
// ============================================================

// Đảm bảo thư mục lưu trữ ảnh vật lý wwwroot/uploads/products luôn tồn tại
var contentRoot = app.Environment.ContentRootPath;
var wwwrootPath = Path.Combine(contentRoot, "wwwroot");
var uploadsProductDir = Path.Combine(wwwrootPath, "uploads", "products");
if (!Directory.Exists(uploadsProductDir))
{
    Directory.CreateDirectory(uploadsProductDir);
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Global Exception Handler Middleware xử lý ngoại lệ tập trung chuẩn hóa thông báo tiếng Việt
app.UseMiddleware<GlobalExceptionMiddleware>();

app.UseRouting();

// Phục vụ file tĩnh trong wwwroot (Hình ảnh tải lên từ Seller)
app.UseStaticFiles();

// Đăng ký phục vụ riêng thư mục /uploads để đảm bảo ảnh luôn hiển thị đúng
var uploadsDir = Path.Combine(wwwrootPath, "uploads");
if (Directory.Exists(uploadsDir))
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(uploadsDir),
        RequestPath = "/uploads"
    });
}

// Sử dụng CORS cho React
app.UseCors("AllowReactApp");

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
 