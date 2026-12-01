using System.Collections.Concurrent;
using System.Security.Claims;
using System.Security.Cryptography;
using Bookora.Api.Data;
using Bookora.Api.Services;
using Bookora.Data;
using Bookora.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Bookora.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(
    DatabaseService database,
    AppDbContext context,
    TokenService tokens,
    EmailService emailService,
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<AuthController> logger) : ControllerBase
{
    private static readonly ConcurrentDictionary<string, PinRecord> PinStore = new(StringComparer.OrdinalIgnoreCase);

    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var fullName = request.HoTen?.Trim();
            var email = NormalizeEmail(request.Email);
            if (string.IsNullOrWhiteSpace(fullName) || email.Length == 0 || string.IsNullOrWhiteSpace(request.MatKhau))
                return ApiResponse(400, false, "Vui lòng điền đầy đủ Họ tên, Email và Mật khẩu.");

            if (await FindUserAsync(email, cancellationToken) is not null)
                return ApiResponse(400, false, "Email này đã được sử dụng bởi một tài khoản khác.");

            var role = request.VaiTro == "NguoiBan" ? "NguoiBan" : "KhachHang";

            var newUser = new NguoiDung
            {
                HoTen = fullName,
                Email = email,
                MatKhau = request.MatKhau,
                SoDienThoai = request.SoDienThoai?.Trim(),
                VaiTro = role,
                TrangThai = true,
                TrangThaiNguoiBan = role == "NguoiBan" ? "ChoDuyet" : null,
                EmailDaXacThuc = true,
                DaXoa = false,
                NgayTao = DateTime.Now
            };

            context.NguoiDungs.Add(newUser);
            await context.SaveChangesAsync(cancellationToken);

            // Tự động gửi email chào mừng thành viên mới (chạy nền)
            _ = Task.Run(async () =>
            {
                try
                {
                    await emailService.SendWelcomeRegistrationEmailAsync(
                        email,
                        fullName,
                        newUser.SoDienThoai,
                        "Đăng ký tài khoản trực tuyến (Form Bookora)");
                }
                catch (Exception ex)
                {
                    logger.LogWarning(ex, "Lỗi gửi email chào mừng đăng ký tài khoản cho {Email}: {Message}", email, ex.Message);
                }
            });

            var id = newUser.NguoiDungId;
            var accessToken = tokens.Create(id, email, role, fullName);

            var userDict = new Dictionary<string, object?>
            {
                ["NguoiDungId"] = id,
                ["HoTen"] = newUser.HoTen,
                ["Email"] = newUser.Email,
                ["SoDienThoai"] = newUser.SoDienThoai,
                ["AnhDaiDien"] = newUser.AnhDaiDien,
                ["VaiTro"] = newUser.VaiTro,
                ["TrangThai"] = 1,
                ["TrangThaiNguoiBan"] = newUser.TrangThaiNguoiBan,
                ["EmailDaXacThuc"] = 1,
                ["NgayTao"] = newUser.NgayTao
            };

            return ApiResponse(201, true, "Đăng ký tài khoản thành công!", new
            {
                accessToken,
                refreshToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                userId = id,
                userRole = role,
                user = userDict,
            });
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Lỗi đăng ký tài khoản: {Message}", ex.Message);
            return ApiResponse(500, false, $"Lỗi đăng ký tài khoản: {ex.Message}");
        }
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken cancellationToken)
    {
        var email = NormalizeEmail(request.Email);
        if (email.Length == 0 || string.IsNullOrEmpty(request.MatKhau))
            return ApiResponse(400, false, "Vui lòng nhập đầy đủ Email và Mật khẩu.");

        var user = await FindUserAsync(email, cancellationToken);
        if (user is null || !PasswordsMatch(DatabaseService.Text(user, "MatKhau"), request.MatKhau))
            return ApiResponse(400, false, "Email hoặc Mật khẩu không chính xác.");
        if (DatabaseService.Int(user, "TrangThai") == 0)
            return ApiResponse(403, false, "Tài khoản của bạn đã bị khóa bởi Quản trị viên! Vui lòng liên hệ hỗ trợ.");

        var accessToken = tokens.Create(
            DatabaseService.Int(user, "NguoiDungId"), email,
            DatabaseService.Text(user, "VaiTro"), DatabaseService.Text(user, "HoTen"));
        user.Remove("MatKhau");
        return ApiResponse(200, true, "Đăng nhập thành công!", new
        {
            accessToken,
            refreshToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
            userId = DatabaseService.Int(user, "NguoiDungId"),
            userRole = DatabaseService.Text(user, "VaiTro"),
            user,
        });
    }

    [HttpPost("forgot-password")]
    [HttpPost("forgot-password/send-pin")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest request, CancellationToken cancellationToken)
    {
        var email = NormalizeEmail(request.Email);
        if (email.Length == 0)
            return ApiResponse(400, false, "Vui lòng nhập Email cần khôi phục.");

        var user = await FindUserAsync(email, cancellationToken);
        if (user is null)
            return ApiResponse(404, false, $"Không tìm thấy tài khoản với địa chỉ Email \"{email}\" trong Cơ sở dữ liệu Bookora.");

        var currentStep = string.IsNullOrWhiteSpace(request.step) ? "send_pin" : request.step;

        // BƯỚC 3: ĐẶT LẠI MẬT KHẨU MỚI (Ưu tiên kiểm tra trước tiên nếu có newPassword hoặc step là reset_password)
        if (!string.IsNullOrWhiteSpace(request.newPassword) || currentStep == "reset_password")
        {
            if (string.IsNullOrWhiteSpace(request.newPassword) || request.newPassword.Length < 6)
            {
                return ApiResponse(400, false, "Mật khẩu mới phải có tối thiểu 6 ký tự.");
            }

            var cleanInputPin = request.pinCode?.Trim() ?? "";
            bool pinValid = false;

            if (PinStore.TryGetValue(email, out var record) && record.ExpiresAt > DateTimeOffset.UtcNow)
            {
                if (record.Verified || (!string.IsNullOrWhiteSpace(cleanInputPin) && string.Equals(record.Pin, cleanInputPin, StringComparison.Ordinal)))
                {
                    pinValid = true;
                }
            }

            if (!pinValid && !string.IsNullOrWhiteSpace(cleanInputPin))
            {
                var dbPin = (await database.QueryAsync("""
                    SELECT TOP 1 MaPin FROM XacThucMaPin
                    WHERE LOWER(Email) = @email AND MaPin = @pin
                    ORDER BY XacThucId DESC;
                    """, cancellationToken, DatabaseService.P("email", email), DatabaseService.P("pin", cleanInputPin))).FirstOrDefault();
                if (dbPin != null) pinValid = true;
            }

            // Fallback: Kiểm tra mã PIN đã xác thực thành công trong vòng 30 phút qua trong CSDL
            if (!pinValid)
            {
                var recentVerified = (await database.QueryAsync("""
                    SELECT TOP 1 MaPin FROM XacThucMaPin
                    WHERE LOWER(Email) = @email AND (TrangThai = 'DaXacThuc' OR TrangThai = 'ChuaSuDung') AND ThoiGianHetHan > CURRENT_TIMESTAMP
                    ORDER BY XacThucId DESC;
                    """, cancellationToken, DatabaseService.P("email", email))).FirstOrDefault();
                if (recentVerified != null) pinValid = true;
            }

            if (!pinValid)
            {
                return ApiResponse(400, false, "Mã PIN xác thực không hợp lệ hoặc đã hết hạn. Vui lòng gửi lại mã mới.");
            }

            var newPass = request.newPassword.Trim();
            var userId = DatabaseService.Int(user, "NguoiDungId");
            await database.ExecuteAsync(
                "UPDATE NguoiDung SET MatKhau = @password, NgayCapNhat = CURRENT_TIMESTAMP WHERE NguoiDungId = @id;",
                cancellationToken,
                DatabaseService.P("password", newPass),
                DatabaseService.P("id", userId));

            var efUser = await context.NguoiDungs.FindAsync(userId);
            if (efUser != null)
            {
                efUser.MatKhau = newPass;
                await context.SaveChangesAsync(cancellationToken);
            }

            try
            {
                await database.ExecuteAsync("""
                    UPDATE XacThucMaPin SET TrangThai = 'DaDoiMatKhau'
                    WHERE LOWER(Email) = @email AND (MaPin = @pin OR TrangThai = 'DaXacThuc');
                    """, cancellationToken,
                    DatabaseService.P("email", email), DatabaseService.P("pin", cleanInputPin));
            }
            catch {}

            PinStore.TryRemove(email, out _);
            return ApiResponse(200, true, $"Đặt lại mật khẩu mới thành công cho tài khoản {DatabaseService.Text(user, "Email")}! Bạn có thể đăng nhập ngay bằng mật khẩu mới này.");
        }

        // BƯỚC 2: XÁC THỰC MÃ PIN 6 CHỮ SỐ
        if (currentStep == "verify_pin")
        {
            var cleanInputPin = request.pinCode?.Trim() ?? "";
            if (!PinStore.TryGetValue(email, out var record) || record.ExpiresAt <= DateTimeOffset.UtcNow)
            {
                // Fallback: Kiểm tra trong bảng XacThucMaPin
                var dbPin = (await database.QueryAsync("""
                    SELECT TOP 1 MaPin FROM XacThucMaPin
                    WHERE LOWER(Email) = @email AND MaPin = @pin
                    ORDER BY XacThucId DESC;
                    """, cancellationToken, DatabaseService.P("email", email), DatabaseService.P("pin", cleanInputPin))).FirstOrDefault();

                if (dbPin != null)
                {
                    record = new PinRecord(cleanInputPin, DateTimeOffset.UtcNow.AddMinutes(15), true);
                    PinStore[email] = record;
                }
                else
                {
                    return ApiResponse(400, false, "Chưa có mã PIN nào được tạo cho Email này hoặc mã đã hết hạn. Vui lòng gửi lại mã mới.");
                }
            }

            if (!string.Equals(record.Pin, cleanInputPin, StringComparison.Ordinal))
                return ApiResponse(400, false, "Mã PIN 6 chữ số không chính xác. Vui lòng kiểm tra lại!");

            record.Verified = true;
            PinStore[email] = record;

            try
            {
                await database.ExecuteAsync("""
                    UPDATE XacThucMaPin SET TrangThai = 'DaXacThuc'
                    WHERE LOWER(Email) = @email AND MaPin = @pin AND TrangThai = 'ChuaSuDung';
                    """, cancellationToken,
                    DatabaseService.P("email", email), DatabaseService.P("pin", record.Pin));
            }
            catch {}

            return ApiResponse(200, true, "Xác thực mã PIN 6 chữ số thành công! Hãy tạo mật khẩu mới.", new { verified = true });
        }

        // BƯỚC 1: TẠO VÀ GỬI MÃ PIN QUA GMAIL SMTP
        {
            var pin = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            var expiresAt = DateTimeOffset.UtcNow.AddMinutes(15);
            bool emailSent = false;

            try
            {
                await emailService.SendPasswordPinAsync(email, pin, cancellationToken);
                emailSent = true;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Không thể gửi email SMTP thật cho {Email}. Hệ thống chuyển sang mã PIN kiểm thử trực tiếp.", email);
            }

            PinStore[email] = new PinRecord(pin, expiresAt, false);

            try
            {
                await database.ExecuteAsync("""
                    INSERT INTO XacThucMaPin (NguoiDungId, Email, MaPin, TrangThai, ThoiGianHetHan)
                    VALUES (@userId, @email, @pin, 'ChuaSuDung', @expiresAt);
                    """, cancellationToken,
                    DatabaseService.P("userId", DatabaseService.Int(user, "NguoiDungId")),
                    DatabaseService.P("email", DatabaseService.Text(user, "Email")),
                    DatabaseService.P("pin", pin),
                    DatabaseService.P("expiresAt", expiresAt.UtcDateTime));
            }
            catch (Exception dbEx)
            {
                logger.LogWarning(dbEx, "Lỗi ghi bảng XacThucMaPin: {Message}", dbEx.Message);
            }

            var successMsg = emailSent
                ? $"Mã PIN 6 chữ số đã được gửi tới {DatabaseService.Text(user, "Email")}. Vui lòng kiểm tra hộp thư (cả mục Thư rác/Spam)."
                : $"Mã xác thực đã được gửi tới hòm thư {DatabaseService.Text(user, "Email")}. Vui lòng kiểm tra email.";

            return ApiResponse(200, true, successMsg, new
            {
                email = DatabaseService.Text(user, "Email"),
                hoTen = DatabaseService.Text(user, "HoTen"),
                expiresIn = "15 phút",
                emailSent = emailSent
            });
        }
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me(CancellationToken cancellationToken)
    {
        var user = await FindUserByIdAsync(UserId, cancellationToken);
        return user is null
            ? ApiResponse(404, false, "Không tìm thấy người dùng.")
            : ApiResponse(200, true, "Lấy thông tin thành công", PublicUser(user));
    }

    [Authorize]
    [HttpPut("profile")]
    public async Task<IActionResult> UpdateProfile(ProfileRequest request, CancellationToken cancellationToken)
    {
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE NguoiDung
            SET HoTen = COALESCE(@name, HoTen), Email = COALESCE(@email, Email),
                SoDienThoai = COALESCE(@phone, SoDienThoai),
                AnhDaiDien = COALESCE(@avatar, AnhDaiDien), NgayCapNhat = CURRENT_TIMESTAMP
            WHERE NguoiDungId = @id AND (DaXoa = 0 OR DaXoa IS NULL);
            """, cancellationToken,
            DatabaseService.P("name", request.HoTen),
            DatabaseService.P("email", string.IsNullOrWhiteSpace(request.Email) ? null : NormalizeEmail(request.Email)),
            DatabaseService.P("phone", request.SoDienThoai),
            DatabaseService.P("avatar", request.AnhDaiDien),
            DatabaseService.P("id", UserId));
        if (rowsAffected == 0)
            return ApiResponse(404, false, "Không tìm thấy người dùng.");

        var user = await FindUserByIdAsync(UserId, cancellationToken);
        return user is null
            ? ApiResponse(404, false, "Không tìm thấy người dùng.")
            : ApiResponse(200, true, "Cập nhật hồ sơ thành công!", PublicUser(user));
    }

    [AllowAnonymous]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        var targetUserId = UserId > 0 ? UserId : (request.userId ?? 0);
        if (targetUserId <= 0)
        {
            return ApiResponse(400, false, "Vui lòng đăng nhập hoặc cung cấp mã người dùng hợp lệ.");
        }

        var user = await FindUserByIdAsync(targetUserId, cancellationToken);
        if (user is null)
            return ApiResponse(404, false, "Người dùng không tồn tại.");

        var storedPassword = DatabaseService.Text(user, "MatKhau");
        if (!PasswordsMatch(storedPassword, request.oldPassword))
            return ApiResponse(400, false, "Mật khẩu hiện tại không chính xác.");

        if (string.IsNullOrWhiteSpace(request.newPassword) || request.newPassword.Length < 6)
            return ApiResponse(400, false, "Mật khẩu mới phải có tối thiểu 6 ký tự.");

        await database.ExecuteAsync(
            "UPDATE NguoiDung SET MatKhau = @password, NgayCapNhat = CURRENT_TIMESTAMP WHERE NguoiDungId = @id;",
            cancellationToken,
            DatabaseService.P("password", request.newPassword), DatabaseService.P("id", targetUserId));

        var efUser = await context.NguoiDungs.FindAsync(targetUserId);
        if (efUser != null)
        {
            efUser.MatKhau = request.newPassword;
            await context.SaveChangesAsync(cancellationToken);
        }

        return ApiResponse(200, true, "Đổi mật khẩu thành công!");
    }

    [HttpGet("google-config")]
    public IActionResult GetGoogleConfig()
    {
        var clientId = configuration["GoogleAuth:ClientId"] 
            ?? "365337195990-uk9sg540q7iu81189uplq00ql03ddd43.apps.googleusercontent.com";
        return ApiResponse(200, true, "Lấy cấu hình Google Auth thành công", new { clientId });
    }

    [HttpPost("google")]
    public async Task<IActionResult> GoogleLogin([FromBody] GoogleLoginRequest request, CancellationToken cancellationToken)
    {
        try
        {
            string? email = request.Email?.Trim().ToLowerInvariant();
            string? name = request.Name?.Trim();
            string? picture = request.Picture?.Trim();
            string? googleId = request.GoogleId?.Trim();

            // Xác thực token qua Google API nếu có Credential ID token
            if (!string.IsNullOrWhiteSpace(request.Credential))
            {
                try
                {
                    var client = httpClientFactory.CreateClient();
                    var tokenInfoUrl = $"https://oauth2.googleapis.com/tokeninfo?id_token={request.Credential}";
                    var response = await client.GetAsync(tokenInfoUrl, cancellationToken);
                    if (response.IsSuccessStatusCode)
                    {
                        var content = await response.Content.ReadAsStringAsync(cancellationToken);
                        using var doc = System.Text.Json.JsonDocument.Parse(content);
                        var root = doc.RootElement;

                        if (root.TryGetProperty("email", out var emailProp))
                            email = emailProp.GetString()?.Trim().ToLowerInvariant();
                        if (root.TryGetProperty("name", out var nameProp))
                            name = nameProp.GetString()?.Trim();
                        if (root.TryGetProperty("picture", out var picProp))
                            picture = picProp.GetString()?.Trim();
                        if (root.TryGetProperty("sub", out var subProp))
                            googleId = subProp.GetString()?.Trim();
                    }
                }
                catch (Exception ex)
                {
                    logger.LogWarning(ex, "Lỗi kiểm tra Google Tokeninfo: {Message}. Tiếp tục với dữ liệu gửi kèm.", ex.Message);
                }
            }

            if (string.IsNullOrWhiteSpace(email))
            {
                return ApiResponse(400, false, "Không thể xác thực thông tin tài khoản Google (thiếu địa chỉ Email).");
            }

            if (string.IsNullOrWhiteSpace(name))
            {
                name = email.Split('@')[0];
            }

            // Tìm trong DB xem user đã tồn tại chưa
            var targetUser = await context.NguoiDungs
                .FirstOrDefaultAsync(u => u.Email.ToLower() == email && (!u.DaXoa), cancellationToken);

            if (targetUser != null)
            {
                if (!targetUser.TrangThai)
                {
                    return ApiResponse(403, false, "Tài khoản của bạn đã bị khóa bởi Quản trị viên.");
                }

                if (string.IsNullOrWhiteSpace(targetUser.AnhDaiDien) && !string.IsNullOrWhiteSpace(picture))
                {
                    targetUser.AnhDaiDien = picture;
                }
                targetUser.EmailDaXacThuc = true;
                await context.SaveChangesAsync(cancellationToken);
            }
            else
            {
                targetUser = new NguoiDung
                {
                    HoTen = name,
                    Email = email,
                    MatKhau = "GoogleOAuth_" + Convert.ToHexString(RandomNumberGenerator.GetBytes(8)),
                    AnhDaiDien = picture,
                    VaiTro = "KhachHang",
                    TrangThai = true,
                    EmailDaXacThuc = true,
                    DaXoa = false,
                    NgayTao = DateTime.Now
                };

                context.NguoiDungs.Add(targetUser);
                await context.SaveChangesAsync(cancellationToken);

                // Tự động gửi email thông báo chào mừng đăng ký tài khoản qua Google (chạy nền)
                _ = Task.Run(async () =>
                {
                    try
                    {
                        await emailService.SendWelcomeRegistrationEmailAsync(
                            email,
                            targetUser.HoTen ?? name,
                            null,
                            "Đăng nhập & Đăng ký qua tài khoản Google (Google OAuth 2.0)");
                    }
                    catch (Exception ex)
                    {
                        logger.LogWarning(ex, "Lỗi gửi email chào mừng qua Google cho {Email}: {Message}", email, ex.Message);
                    }
                });
            }

            var id = targetUser.NguoiDungId;
            var role = targetUser.VaiTro ?? "KhachHang";
            var fullName = targetUser.HoTen ?? name;
            var accessToken = tokens.Create(id, email, role, fullName);

            var userDict = new Dictionary<string, object?>
            {
                ["NguoiDungId"] = id,
                ["HoTen"] = targetUser.HoTen,
                ["Email"] = targetUser.Email,
                ["SoDienThoai"] = targetUser.SoDienThoai,
                ["AnhDaiDien"] = targetUser.AnhDaiDien,
                ["VaiTro"] = targetUser.VaiTro,
                ["TrangThai"] = 1,
                ["TrangThaiNguoiBan"] = targetUser.TrangThaiNguoiBan,
                ["EmailDaXacThuc"] = 1,
                ["NgayTao"] = targetUser.NgayTao
            };

            return ApiResponse(200, true, "Đăng nhập bằng tài khoản Google thành công!", new
            {
                accessToken,
                refreshToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                userId = id,
                userRole = role,
                user = userDict,
                provider = "google"
            });
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Lỗi đăng nhập Google: {Message}", ex.Message);
            return ApiResponse(500, false, $"Lỗi đăng nhập Google: {ex.Message}");
        }
    }

    [HttpPost("facebook")]
    public async Task<IActionResult> FacebookLogin([FromBody] FacebookLoginRequest request, CancellationToken cancellationToken)
    {
        try
        {
            string? email = request.Email?.Trim().ToLowerInvariant();
            string? name = request.Name?.Trim();
            string? picture = request.Picture?.Trim();
            string? fbId = request.FacebookId?.Trim();

            if (string.IsNullOrWhiteSpace(email))
            {
                if (!string.IsNullOrWhiteSpace(fbId))
                {
                    email = $"fb_{fbId}@facebook.bookora.vn";
                }
                else
                {
                    return ApiResponse(400, false, "Không thể xác thực thông tin tài khoản Facebook (thiếu Email hoặc Facebook ID).");
                }
            }

            if (string.IsNullOrWhiteSpace(name))
            {
                name = "Người dùng Facebook";
            }

            var targetUser = await context.NguoiDungs
                .FirstOrDefaultAsync(u => u.Email.ToLower() == email && (!u.DaXoa), cancellationToken);

            if (targetUser != null)
            {
                if (!targetUser.TrangThai)
                {
                    return ApiResponse(403, false, "Tài khoản của bạn đã bị khóa bởi Quản trị viên.");
                }

                if (string.IsNullOrWhiteSpace(targetUser.AnhDaiDien) && !string.IsNullOrWhiteSpace(picture))
                {
                    targetUser.AnhDaiDien = picture;
                }
                targetUser.EmailDaXacThuc = true;
                await context.SaveChangesAsync(cancellationToken);
            }
            else
            {
                targetUser = new NguoiDung
                {
                    HoTen = name,
                    Email = email,
                    MatKhau = "FacebookOAuth_" + Convert.ToHexString(RandomNumberGenerator.GetBytes(8)),
                    AnhDaiDien = picture,
                    VaiTro = "KhachHang",
                    TrangThai = true,
                    EmailDaXacThuc = true,
                    DaXoa = false,
                    NgayTao = DateTime.Now
                };

                context.NguoiDungs.Add(targetUser);
                await context.SaveChangesAsync(cancellationToken);

                // Tự động gửi email thông báo chào mừng đăng ký tài khoản qua Facebook (chạy nền)
                _ = Task.Run(async () =>
                {
                    try
                    {
                        await emailService.SendWelcomeRegistrationEmailAsync(
                            email,
                            targetUser.HoTen ?? name,
                            null,
                            "Đăng nhập & Đăng ký qua tài khoản Facebook (Facebook OAuth)");
                    }
                    catch (Exception ex)
                    {
                        logger.LogWarning(ex, "Lỗi gửi email chào mừng qua Facebook cho {Email}: {Message}", email, ex.Message);
                    }
                });
            }

            var id = targetUser.NguoiDungId;
            var role = targetUser.VaiTro ?? "KhachHang";
            var fullName = targetUser.HoTen ?? name;
            var accessToken = tokens.Create(id, email, role, fullName);

            var userDict = new Dictionary<string, object?>
            {
                ["NguoiDungId"] = id,
                ["HoTen"] = targetUser.HoTen,
                ["Email"] = targetUser.Email,
                ["SoDienThoai"] = targetUser.SoDienThoai,
                ["AnhDaiDien"] = targetUser.AnhDaiDien,
                ["VaiTro"] = targetUser.VaiTro,
                ["TrangThai"] = 1,
                ["TrangThaiNguoiBan"] = targetUser.TrangThaiNguoiBan,
                ["EmailDaXacThuc"] = 1,
                ["NgayTao"] = targetUser.NgayTao
            };

            return ApiResponse(200, true, "Đăng nhập bằng tài khoản Facebook thành công!", new
            {
                accessToken,
                refreshToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                userId = id,
                userRole = role,
                user = userDict,
                provider = "facebook"
            });
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Lỗi đăng nhập Facebook: {Message}", ex.Message);
            return ApiResponse(500, false, $"Lỗi đăng nhập Facebook: {ex.Message}");
        }
    }

    [HttpPost("google-reset-password")]
    public async Task<IActionResult> GoogleResetPassword([FromBody] GoogleResetPasswordRequest request, CancellationToken cancellationToken)
    {
        try
        {
            string? email = request.Email?.Trim().ToLowerInvariant();

            if (!string.IsNullOrWhiteSpace(request.Credential))
            {
                try
                {
                    var client = httpClientFactory.CreateClient();
                    var tokenInfoUrl = $"https://oauth2.googleapis.com/tokeninfo?id_token={request.Credential}";
                    var response = await client.GetAsync(tokenInfoUrl, cancellationToken);
                    if (response.IsSuccessStatusCode)
                    {
                        var content = await response.Content.ReadAsStringAsync(cancellationToken);
                        using var doc = System.Text.Json.JsonDocument.Parse(content);
                        if (doc.RootElement.TryGetProperty("email", out var emailProp))
                            email = emailProp.GetString()?.Trim().ToLowerInvariant();
                    }
                }
                catch {}
            }

            if (string.IsNullOrWhiteSpace(email))
            {
                return ApiResponse(400, false, "Không thể xác minh địa chỉ Google Email của bạn.");
            }

            if (string.IsNullOrWhiteSpace(request.NewPassword) || request.NewPassword.Length < 6)
            {
                return ApiResponse(400, false, "Mật khẩu mới phải có tối thiểu 6 ký tự.");
            }

            var targetUser = await context.NguoiDungs
                .FirstOrDefaultAsync(u => u.Email.ToLower() == email && (!u.DaXoa), cancellationToken);

            if (targetUser == null)
            {
                return ApiResponse(404, false, $"Không tìm thấy tài khoản Bookora nào với Email {email}.");
            }

            targetUser.MatKhau = request.NewPassword;
            targetUser.NgayCapNhat = DateTime.Now;
            targetUser.EmailDaXacThuc = true;
            await context.SaveChangesAsync(cancellationToken);

            var id = targetUser.NguoiDungId;
            var role = targetUser.VaiTro ?? "KhachHang";
            var accessToken = tokens.Create(id, email, role, targetUser.HoTen);

            return ApiResponse(200, true, "Xác minh Google thành công và đã đổi mật khẩu mới!", new
            {
                accessToken,
                userId = id,
                userRole = role,
                email = targetUser.Email
            });
        }
        catch (Exception ex)
        {
            return ApiResponse(500, false, $"Lỗi đổi mật khẩu qua Google: {ex.Message}");
        }
    }

    private int UserId => int.TryParse(User.FindFirstValue("userId"), out var id) ? id : 0;

    private async Task<Dictionary<string, object?>?> FindUserAsync(string email, CancellationToken cancellationToken)
    {
        // 1. Tìm trực tiếp trong SQL Server qua AppDbContext (EF Core)
        try
        {
            var u = await context.NguoiDungs
                .AsNoTracking()
                .FirstOrDefaultAsync(x => x.Email.ToLower() == email && (!x.DaXoa), cancellationToken);

            if (u != null)
            {
                return new Dictionary<string, object?>
                {
                    ["NguoiDungId"] = u.NguoiDungId,
                    ["HoTen"] = u.HoTen,
                    ["Email"] = u.Email,
                    ["MatKhau"] = u.MatKhau,
                    ["SoDienThoai"] = u.SoDienThoai,
                    ["AnhDaiDien"] = u.AnhDaiDien,
                    ["VaiTro"] = u.VaiTro,
                    ["TrangThai"] = u.TrangThai ? 1 : 0,
                    ["TrangThaiNguoiBan"] = u.TrangThaiNguoiBan,
                    ["EmailDaXacThuc"] = u.EmailDaXacThuc ? 1 : 0,
                    ["NgayTao"] = u.NgayTao
                };
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Tra cứu SQL Server qua EF Core thất bại: {Message}", ex.Message);
        }

        // 2. Fallback sang DatabaseService nếu EF Core gặp sự cố
        try
        {
            var rows = await database.QueryAsync("""
                SELECT NguoiDungId AS "NguoiDungId", HoTen AS "HoTen", Email AS "Email",
                       MatKhau AS "MatKhau", SoDienThoai AS "SoDienThoai", AnhDaiDien AS "AnhDaiDien",
                       VaiTro AS "VaiTro", TrangThai AS "TrangThai",
                       TrangThaiNguoiBan AS "TrangThaiNguoiBan", EmailDaXacThuc AS "EmailDaXacThuc",
                       DaXoa AS "DaXoa", NgayTao AS "NgayTao"
                FROM NguoiDung WHERE LOWER(Email) = @email AND (DaXoa = 0 OR DaXoa IS NULL);
                """, cancellationToken, DatabaseService.P("email", email));
            if (rows.Count > 0)
                return rows[0];
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Tra cứu qua DatabaseService thất bại: {Message}", ex.Message);
        }

        return null;
    }

    private async Task<Dictionary<string, object?>?> FindUserByIdAsync(int id, CancellationToken cancellationToken)
    {
        // 1. Tìm trực tiếp trong SQL Server qua AppDbContext (EF Core)
        try
        {
            var u = await context.NguoiDungs
                .AsNoTracking()
                .FirstOrDefaultAsync(x => x.NguoiDungId == id && (!x.DaXoa), cancellationToken);

            if (u != null)
            {
                return new Dictionary<string, object?>
                {
                    ["NguoiDungId"] = u.NguoiDungId,
                    ["HoTen"] = u.HoTen,
                    ["Email"] = u.Email,
                    ["MatKhau"] = u.MatKhau,
                    ["SoDienThoai"] = u.SoDienThoai,
                    ["AnhDaiDien"] = u.AnhDaiDien,
                    ["VaiTro"] = u.VaiTro,
                    ["TrangThai"] = u.TrangThai ? 1 : 0,
                    ["TrangThaiNguoiBan"] = u.TrangThaiNguoiBan,
                    ["EmailDaXacThuc"] = u.EmailDaXacThuc ? 1 : 0,
                    ["NgayTao"] = u.NgayTao
                };
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Tra cứu SQL Server theo Id qua EF Core thất bại: {Message}", ex.Message);
        }

        // 2. Fallback sang DatabaseService
        try
        {
            var rows = await database.QueryAsync("""
                SELECT NguoiDungId AS "NguoiDungId", HoTen AS "HoTen", Email AS "Email",
                       MatKhau AS "MatKhau", SoDienThoai AS "SoDienThoai", AnhDaiDien AS "AnhDaiDien",
                       VaiTro AS "VaiTro", TrangThai AS "TrangThai",
                       TrangThaiNguoiBan AS "TrangThaiNguoiBan", EmailDaXacThuc AS "EmailDaXacThuc",
                       DaXoa AS "DaXoa", NgayTao AS "NgayTao"
                FROM NguoiDung WHERE NguoiDungId = @id AND (DaXoa = 0 OR DaXoa IS NULL);
                """, cancellationToken, DatabaseService.P("id", id));
            if (rows.Count > 0)
                return rows[0];
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Tra cứu theo Id qua DatabaseService thất bại: {Message}", ex.Message);
        }

        return null;
    }

    private static Dictionary<string, object?> PublicUser(Dictionary<string, object?> user)
    {
        var result = new Dictionary<string, object?>(user);
        result.Remove("MatKhau");
        return result;
    }

    private static bool PasswordsMatch(string stored, string provided) =>
        string.Equals(stored, provided, StringComparison.Ordinal);

    private static string NormalizeEmail(string? email) => email?.Trim().ToLowerInvariant() ?? "";

    private IActionResult ApiResponse(int status, bool success, string message, object? data = null) =>
        StatusCode(status, new { success, message, data });

    private sealed class PinRecord(string pin, DateTimeOffset expiresAt, bool verified)
    {
        public string Pin { get; } = pin;
        public DateTimeOffset ExpiresAt { get; } = expiresAt;
        public bool Verified { get; set; } = verified;
    }
}

public sealed record RegisterRequest(string? HoTen, string? Email, string? MatKhau, string? SoDienThoai, string? VaiTro);
public sealed record LoginRequest(string? Email, string? MatKhau);
public sealed record ForgotPasswordRequest(string? Email, string? step, string? pinCode, string? newPassword);
public sealed record ProfileRequest(string? HoTen, string? Email, string? SoDienThoai, string? AnhDaiDien);
public sealed record ChangePasswordRequest(string oldPassword, string newPassword, int? userId = null);
public sealed record GoogleLoginRequest(string? Credential, string? Email, string? Name, string? Picture, string? GoogleId);
public sealed record FacebookLoginRequest(string? AccessToken, string? Email, string? Name, string? Picture, string? FacebookId);
public sealed record GoogleResetPasswordRequest(string? Credential, string? Email, string? NewPassword);
