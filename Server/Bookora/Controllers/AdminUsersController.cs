using System.Text.Json;
using Bookora.Api.Data;
using Bookora.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Bookora.Api.Controllers;

[ApiController]
[Authorize(Roles = "Admin,QuanTriVien")]
[Route("api/admin")]
public sealed class AdminUsersController(DatabaseService database, EmailService emailService) : ControllerBase
{
    [HttpGet("users")]
    public async Task<IActionResult> Users([FromQuery] string? search, [FromQuery] string? role,
        [FromQuery] string? status, CancellationToken cancellationToken)
    {
        var sql = """
            SELECT NguoiDungId AS "NguoiDungId", HoTen AS "HoTen", Email AS "Email",
                   MatKhau AS "MatKhau", SoDienThoai AS "SoDienThoai", AnhDaiDien AS "AnhDaiDien",
                   VaiTro AS "VaiTro", TrangThai AS "TrangThai", TrangThaiNguoiBan AS "TrangThaiNguoiBan",
                   EmailDaXacThuc AS "EmailDaXacThuc", NgayTao AS "NgayTao", DaXoa AS "DaXoa"
            FROM NguoiDung WHERE (DaXoa = 0 OR DaXoa IS NULL)
            """;
        var parameters = new List<Microsoft.Data.SqlClient.SqlParameter>();
        if (!string.IsNullOrWhiteSpace(search))
        {
            sql += " AND (LOWER(HoTen) LIKE @search OR LOWER(Email) LIKE @search OR SoDienThoai LIKE @search)";
            parameters.Add(DatabaseService.P("search", $"%{search.Trim().ToLowerInvariant()}%"));
        }
        var normalizedRole = role switch { "Seller" => "NguoiBan", "Customer" => "KhachHang", _ => role };
        if (!string.IsNullOrWhiteSpace(normalizedRole) && normalizedRole.ToLowerInvariant() != "all")
        {
            sql += " AND VaiTro = @role";
            parameters.Add(DatabaseService.P("role", normalizedRole));
        }
        if (int.TryParse(status, out var statusValue))
        {
            sql += " AND TrangThai = @status";
            parameters.Add(DatabaseService.P("status", statusValue));
        }
        sql += " ORDER BY NguoiDungId;";
        var rows = await database.QueryAsync(sql, cancellationToken, [.. parameters]);
        rows.ForEach(row => row.Remove("MatKhau"));
        return Reply(200, true, "Lấy danh sách người dùng thành công", rows);
    }

    [HttpGet("users/{id:int}")]
    public async Task<IActionResult> UserDetail(int id, CancellationToken cancellationToken)
    {
        var user = await UserRow(id, cancellationToken);
        if (user is null) return Reply(404, false, "Không tìm thấy người dùng này.");
        user.Remove("MatKhau");
        var shops = await database.QueryAsync("""
            SELECT s.CuaHangId AS "CuaHangId", s.NguoiBanId AS "NguoiBanId",
                   s.TenCuaHang AS "TenCuaHang", s.MoTa AS "MoTa", s.Logo AS "Logo",
                   s.SoDienThoai AS "SoDienThoai", s.DiaChi AS "DiaChi", s.TrangThai AS "TrangThai",
                   s.NgayTao AS "NgayTao", u.HoTen AS "TenNguoiBan", u.Email AS "EmailNguoiBan"
            FROM CuaHang s JOIN NguoiDung u ON u.NguoiDungId = s.NguoiBanId
            WHERE s.NguoiBanId = @id ORDER BY s.CuaHangId;
            """, cancellationToken, DatabaseService.P("id", id));
        var orders = await OrdersForUser(id, cancellationToken);
        return Reply(200, true, "Lấy chi tiết người dùng thành công", new { user, shops, orders });
    }

    [HttpPut("users/{id:int}")]
    public async Task<IActionResult> UpdateUser(int id, JsonElement body, CancellationToken cancellationToken)
    {
        var role = NormalizeRole(String(body, "VaiTro"));
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE NguoiDung SET
                HoTen = COALESCE(@name, HoTen), Email = COALESCE(@email, Email),
                SoDienThoai = COALESCE(@phone, SoDienThoai), AnhDaiDien = COALESCE(@avatar, AnhDaiDien),
                VaiTro = COALESCE(@role, VaiTro), TrangThai = COALESCE(@status, TrangThai),
                TrangThaiNguoiBan = CASE WHEN @role = 'NguoiBan' AND TrangThaiNguoiBan IS NULL
                                         THEN 'DaDuyet' ELSE TrangThaiNguoiBan END,
                NgayCapNhat = CURRENT_TIMESTAMP
            WHERE NguoiDungId = @id AND (DaXoa = 0 OR DaXoa IS NULL);
            """, cancellationToken,
            DatabaseService.P("name", StringOrNull(body, "HoTen")),
            DatabaseService.P("email", StringOrNull(body, "Email")?.Trim().ToLowerInvariant()),
            DatabaseService.P("phone", StringOrNull(body, "SoDienThoai")),
            DatabaseService.P("avatar", StringOrNull(body, "AnhDaiDien")),
            DatabaseService.P("role", role),
            DatabaseService.P("status", IntOrNull(body, "TrangThai")),
            DatabaseService.P("id", id));
        if (rowsAffected == 0) return Reply(404, false, "Không tìm thấy người dùng cần cập nhật.");
        var user = await UserRow(id, cancellationToken);
        if (user is null) return Reply(404, false, "Không tìm thấy người dùng cần cập nhật.");
        user.Remove("MatKhau");
        return Reply(200, true, $"Đã cập nhật thông tin tài khoản [{DatabaseService.Text(user, "HoTen")}] thành công!", user);
    }

    [HttpPut("users/{id:int}/reset-password")]
    public async Task<IActionResult> ResetPassword(int id, JsonElement body, CancellationToken cancellationToken)
    {
        var user = await UserRow(id, cancellationToken);
        if (user is null) return Reply(404, false, "Không tìm thấy người dùng.");
        var password = StringOrNull(body, "newPassword") ?? "123456";
        await database.ExecuteAsync("""
            UPDATE NguoiDung SET MatKhau = @password, NgayCapNhat = CURRENT_TIMESTAMP
            WHERE NguoiDungId = @id AND (DaXoa = 0 OR DaXoa IS NULL);
            """, cancellationToken, DatabaseService.P("password", password), DatabaseService.P("id", id));

        var auditReset = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (auditReset != null)
        {
            await auditReset.LogAsync(HttpContext, "DAT_LAI_MAT_KHAU", $"User #{id}: {DatabaseService.Text(user, "HoTen")} ({DatabaseService.Text(user, "Email")})", "Admin cấp lại mật khẩu mặc định cho tài khoản.");
        }

        return Reply(200, true, $"Đã cấp lại mật khẩu mặc định ({password}) cho tài khoản [{DatabaseService.Text(user, "HoTen")}]!", new { newPassword = password, userId = id });
    }

    [HttpPut("users/{id:int}/toggle-lock")]
    public async Task<IActionResult> ToggleUserLock(int id, CancellationToken cancellationToken)
    {
        if (id == 1) return Reply(400, false, "Không thể khóa tài khoản Quản trị viên mặc định.");
        var user = await UserRow(id, cancellationToken);
        if (user is null) return Reply(404, false, "Không tìm thấy người dùng.");
        var currentStatus = DatabaseService.Int(user, "TrangThai");
        var newStatus = currentStatus == 1 ? 0 : 1;
        await database.ExecuteAsync("""
            UPDATE NguoiDung SET TrangThai = @newStatus, NgayCapNhat = CURRENT_TIMESTAMP
            WHERE NguoiDungId = @id AND (DaXoa = 0 OR DaXoa IS NULL);
            """, cancellationToken, DatabaseService.P("newStatus", newStatus), DatabaseService.P("id", id));
        var updatedUser = await UserRow(id, cancellationToken);
        if (updatedUser is not null) updatedUser.Remove("MatKhau");
        var action = newStatus == 1 ? "Mở khóa" : "Khóa";

        var auditLock = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (auditLock != null)
        {
            var actCode = newStatus == 1 ? "MO_KHOA_TAI_KHOAN" : "KHOA_TAI_KHOAN";
            await auditLock.LogAsync(HttpContext, actCode, $"User #{id}: {DatabaseService.Text(user, "HoTen")} ({DatabaseService.Text(user, "Email")})", $"{action} tài khoản người dùng do quản trị viên thực hiện.");
        }

        return Reply(200, true, $"{action} tài khoản người dùng thành công!", updatedUser);
    }

    [HttpPut("users/{id:int}/role")]
    public async Task<IActionResult> SetUserRole(int id, JsonElement body, CancellationToken cancellationToken)
    {
        var role = NormalizeRole(String(body, "role"));
        if (role is not ("KhachHang" or "NguoiBan" or "Admin"))
            return Reply(400, false, "Vai trò không hợp lệ.");
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE NguoiDung SET VaiTro = @role,
                TrangThaiNguoiBan = CASE WHEN @role = 'NguoiBan' AND TrangThaiNguoiBan IS NULL
                                         THEN 'DaDuyet' ELSE TrangThaiNguoiBan END,
                NgayCapNhat = CURRENT_TIMESTAMP
            WHERE NguoiDungId = @id AND (DaXoa = 0 OR DaXoa IS NULL);
            """, cancellationToken, DatabaseService.P("role", role), DatabaseService.P("id", id));
        if (rowsAffected == 0) return Reply(404, false, "Không tìm thấy người dùng.");
        var user = await UserRow(id, cancellationToken);
        if (user is not null) user.Remove("MatKhau");

        var auditRole = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (auditRole != null && user != null)
        {
            await auditRole.LogAsync(HttpContext, "DOI_VAI_TRO", $"User #{id}: {DatabaseService.Text(user, "HoTen")} ({DatabaseService.Text(user, "Email")})", $"Thay đổi phân quyền vai trò sang [{role}].");
        }

        return Reply(200, true, $"Cập nhật phân quyền thành công: [{role}]!", user);
    }

    [HttpPost("users")]
    public async Task<IActionResult> CreateUser(JsonElement body, CancellationToken cancellationToken)
    {
        var name = String(body, "HoTen").Trim();
        var email = String(body, "Email").Trim().ToLowerInvariant();
        var password = String(body, "MatKhau");
        var role = NormalizeRole(String(body, "VaiTro"));
        if (name.Length == 0 || email.Length == 0 || password.Length == 0 || role.Length == 0)
            return Reply(400, false, "Vui lòng nhập đầy đủ thông tin tài khoản.");
        if (await database.ScalarAsync<int>("SELECT COUNT(*) FROM NguoiDung WHERE LOWER(Email) = @email AND (DaXoa = 0 OR DaXoa IS NULL);",
                cancellationToken, DatabaseService.P("email", email)) > 0)
            return Reply(400, false, "Email này đã tồn tại trên hệ thống.");
        await database.ExecuteAsync("""
            INSERT INTO NguoiDung (HoTen, Email, MatKhau, SoDienThoai, VaiTro, TrangThai, TrangThaiNguoiBan)
            VALUES (@name, @email, @password, @phone, @role, 1, @sellerStatus);
            """, cancellationToken,
            DatabaseService.P("name", name), DatabaseService.P("email", email),
            DatabaseService.P("password", password), DatabaseService.P("phone", StringOrNull(body, "SoDienThoai")),
            DatabaseService.P("role", role), DatabaseService.P("sellerStatus", role == "NguoiBan" ? "ChoDuyet" : null));
        var user = (await database.QueryAsync("""
            SELECT NguoiDungId AS "NguoiDungId", HoTen AS "HoTen", Email AS "Email",
                   SoDienThoai AS "SoDienThoai", VaiTro AS "VaiTro", TrangThai AS "TrangThai",
                   TrangThaiNguoiBan AS "TrangThaiNguoiBan", NgayTao AS "NgayTao"
            FROM NguoiDung WHERE Email = @email;
            """, cancellationToken, DatabaseService.P("email", email))).FirstOrDefault();
        return Reply(201, true, "Tạo tài khoản mới thành công!", user);
    }

    [HttpGet("shops")]
    public async Task<IActionResult> Shops(CancellationToken cancellationToken) =>
        Reply(200, true, "Lấy danh sách cửa hàng thành công", await database.QueryAsync("""
            SELECT s.CuaHangId AS "CuaHangId", s.NguoiBanId AS "NguoiBanId", s.TenCuaHang AS "TenCuaHang",
                   s.MoTa AS "MoTa", s.Logo AS "Logo", s.SoDienThoai AS "SoDienThoai", s.DiaChi AS "DiaChi",
                   CASE WHEN s.TrangThai = 1 THEN 1 ELSE 0 END AS "TrangThai",
                   s.NgayTao AS "NgayTao", s.NgayCapNhat AS "NgayCapNhat",
                   COALESCE(u.HoTen, N'Người Bán') AS "TenNguoiBan",
                   COALESCE(u.Email, N'') AS "EmailNguoiBan"
            FROM CuaHang s LEFT JOIN NguoiDung u ON u.NguoiDungId = s.NguoiBanId ORDER BY s.CuaHangId;
            """, cancellationToken));

    [HttpPut("shops/{id:int}/approve")]
    public async Task<IActionResult> ApproveShop(int id, CancellationToken ct)
    {
        var shop = (await database.QueryAsync("""
            SELECT s.CuaHangId, s.NguoiBanId, s.TenCuaHang, s.SoDienThoai, s.DiaChi,
                   COALESCE(u.HoTen, N'Người Bán') AS "TenNguoiBan",
                   COALESCE(u.Email, N'') AS "EmailNguoiBan"
            FROM CuaHang s
            LEFT JOIN NguoiDung u ON u.NguoiDungId = s.NguoiBanId
            WHERE s.CuaHangId = @id;
            """, ct, DatabaseService.P("id", id))).FirstOrDefault();

        if (shop is null) return Reply(404, false, "Không tìm thấy cửa hàng.");
        await database.ExecuteAsync("UPDATE CuaHang SET TrangThai = 1, NgayCapNhat = CURRENT_TIMESTAMP WHERE CuaHangId = @id;", ct, DatabaseService.P("id", id));
        var sellerId = DatabaseService.Int(shop, "NguoiBanId");
        var shopName = DatabaseService.Text(shop, "TenCuaHang");
        var sellerName = DatabaseService.Text(shop, "TenNguoiBan");
        var sellerEmail = DatabaseService.Text(shop, "EmailNguoiBan");
        var shopPhone = DatabaseService.Text(shop, "SoDienThoai");
        var shopAddress = DatabaseService.Text(shop, "DiaChi");

        if (sellerId > 0)
        {
            await database.ExecuteAsync("UPDATE NguoiDung SET TrangThai = 1, TrangThaiNguoiBan = 'DaDuyet', VaiTro = 'NguoiBan' WHERE NguoiDungId = @id;",
                ct, DatabaseService.P("id", sellerId));
            await Notify(sellerId, "Cửa hàng đã được Admin phê duyệt thành công!",
                $"Chúc mừng cửa hàng \"{shopName}\" đã được phê duyệt.", "KiemDuyet", id, ct);
        }

        // Tự động gửi email thông báo phê duyệt thành công tới email của Shop đã đăng ký (chạy nền bất đồng bộ)
        if (!string.IsNullOrWhiteSpace(sellerEmail))
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    await emailService.SendShopApprovedEmailAsync(sellerEmail, sellerName, shopName, shopPhone, shopAddress);
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[AdminUsersController] Lỗi gửi email phê duyệt shop #{id} ({sellerEmail}): {ex.Message}");
                }
            });
        }

        var auditApprove = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (auditApprove != null)
        {
            await auditApprove.LogAsync(HttpContext, "DUYET_SHOP", $"Shop #{id}: {shopName}", "Phê duyệt kích hoạt gian hàng bán sách mới.");
        }

        var emailSentMsg = !string.IsNullOrWhiteSpace(sellerEmail) ? $" và gửi email thông báo đến {sellerEmail}" : "";
        return Reply(200, true, $"Đã phê duyệt Cửa hàng \"{shopName}\"{emailSentMsg} thành công!", shop);
    }

    [HttpPut("shops/{id:int}/reject")]
    public async Task<IActionResult> RejectShop(int id, JsonElement body, CancellationToken ct)
    {
        var shop = (await database.QueryAsync("""
            SELECT s.CuaHangId, s.NguoiBanId, s.TenCuaHang,
                   COALESCE(u.HoTen, N'Người Bán') AS "TenNguoiBan",
                   COALESCE(u.Email, N'') AS "EmailNguoiBan"
            FROM CuaHang s
            LEFT JOIN NguoiDung u ON u.NguoiDungId = s.NguoiBanId
            WHERE s.CuaHangId = @id;
            """, ct, DatabaseService.P("id", id))).FirstOrDefault();

        if (shop is null) return Reply(404, false, "Không tìm thấy cửa hàng.");
        await database.ExecuteAsync("UPDATE CuaHang SET TrangThai = 0, NgayCapNhat = CURRENT_TIMESTAMP WHERE CuaHangId = @id;", ct, DatabaseService.P("id", id));
        var sellerId = DatabaseService.Int(shop, "NguoiBanId");
        var shopName = DatabaseService.Text(shop, "TenCuaHang");
        var sellerName = DatabaseService.Text(shop, "TenNguoiBan");
        var sellerEmail = DatabaseService.Text(shop, "EmailNguoiBan");
        var reason = StringOrNull(body, "reason") ?? "Hồ sơ chưa đạt tiêu chuẩn quy định của Bookora";

        if (sellerId > 0)
        {
            await database.ExecuteAsync("UPDATE NguoiDung SET TrangThaiNguoiBan = 'TuChoi' WHERE NguoiDungId = @id;",
                ct, DatabaseService.P("id", sellerId));
            await Notify(sellerId, "Hồ sơ mở Cửa hàng bị từ chối phê duyệt",
                $"Hồ sơ đăng ký cửa hàng \"{shopName}\" chưa đạt yêu cầu. Lý do: {reason}",
                "KiemDuyet", id, ct);
        }

        // Tự động gửi email thông báo từ chối kèm lý do (chạy nền bất đồng bộ)
        if (!string.IsNullOrWhiteSpace(sellerEmail))
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    await emailService.SendShopRejectedEmailAsync(sellerEmail, sellerName, shopName, reason);
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[AdminUsersController] Lỗi gửi email từ chối shop #{id} ({sellerEmail}): {ex.Message}");
                }
            });
        }

        var auditReject = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (auditReject != null)
        {
            await auditReject.LogAsync(HttpContext, "TU_CHOI_SHOP", $"Shop #{id}: {shopName}", $"Từ chối duyệt gian hàng. Lý do: {reason}");
        }

        var emailSentMsg = !string.IsNullOrWhiteSpace(sellerEmail) ? $" và gửi email lý do đến {sellerEmail}" : "";
        return Reply(200, true, $"Đã từ chối cấp phép cho cửa hàng \"{shopName}\"{emailSentMsg}.", shop);
    }

    [HttpPut("shops/{id:int}/toggle-lock")]
    public async Task<IActionResult> ToggleShop(int id, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE CuaHang SET TrangThai = CASE WHEN TrangThai = 1 THEN 0 ELSE 1 END,
                NgayCapNhat = CURRENT_TIMESTAMP WHERE CuaHangId = @id;
            """, ct, DatabaseService.P("id", id));
        if (rowsAffected == 0) return Reply(404, false, "Không tìm thấy cửa hàng.");
        var rows = await database.QueryAsync("""
            SELECT CuaHangId AS "CuaHangId", NguoiBanId AS "NguoiBanId", TenCuaHang AS "TenCuaHang",
                   MoTa AS "MoTa", Logo AS "Logo", SoDienThoai AS "SoDienThoai",
                   DiaChi AS "DiaChi", TrangThai AS "TrangThai"
            FROM CuaHang WHERE CuaHangId = @id;
            """, ct, DatabaseService.P("id", id));
        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy cửa hàng.");

        var isUnlocked = DatabaseService.Int(rows[0], "TrangThai") == 1;
        var auditToggle = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (auditToggle != null)
        {
            await auditToggle.LogAsync(HttpContext, isUnlocked ? "MO_KHOA_SHOP" : "KHOA_SHOP", $"Shop #{id}: {DatabaseService.Text(rows[0], "TenCuaHang")}", $"{(isUnlocked ? "Mở khóa hoạt động" : "Tạm khóa")} gian hàng bán sách.");
        }

        return Reply(200, true, $"Đã {(isUnlocked ? "Mở khóa hoạt động" : "Tạm khóa")} cửa hàng \"{DatabaseService.Text(rows[0], "TenCuaHang")}\".", rows[0]);
    }

    [HttpPut("shops/{id:int}/update")]
    public async Task<IActionResult> UpdateShop(int id, JsonElement body, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE CuaHang SET TenCuaHang = COALESCE(@name, TenCuaHang), MoTa = COALESCE(@description, MoTa),
                SoDienThoai = COALESCE(@phone, SoDienThoai), DiaChi = COALESCE(@address, DiaChi),
                Logo = COALESCE(@logo, Logo), TrangThai = COALESCE(@status, TrangThai), NgayCapNhat = CURRENT_TIMESTAMP
            WHERE CuaHangId = @id;
            """, ct, DatabaseService.P("name", StringOrNull(body, "TenCuaHang")),
            DatabaseService.P("description", StringOrNull(body, "MoTa")),
            DatabaseService.P("phone", StringOrNull(body, "SoDienThoai")),
            DatabaseService.P("address", StringOrNull(body, "DiaChi")),
            DatabaseService.P("logo", StringOrNull(body, "Logo")),
            DatabaseService.P("status", IntOrNull(body, "TrangThai")), DatabaseService.P("id", id));
        if (rowsAffected == 0) return Reply(404, false, "Không tìm thấy cửa hàng.");
        var rows = await database.QueryAsync("""
            SELECT CuaHangId AS "CuaHangId", NguoiBanId AS "NguoiBanId", TenCuaHang AS "TenCuaHang",
                   MoTa AS "MoTa", Logo AS "Logo", SoDienThoai AS "SoDienThoai",
                   DiaChi AS "DiaChi", TrangThai AS "TrangThai"
            FROM CuaHang WHERE CuaHangId = @id;
            """, ct, DatabaseService.P("id", id));
        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy cửa hàng.");
        return Reply(200, true, $"Đã cập nhật thông tin cửa hàng \"{DatabaseService.Text(rows[0], "TenCuaHang")}\"!", rows[0]);
    }

    private async Task EnsureProductReportColumnsAsync(CancellationToken ct)
    {
        try
        {
            await database.ExecuteAsync("""
                IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'BiBaoCao')
                    ALTER TABLE SanPham ADD BiBaoCao INT NOT NULL DEFAULT 0;
                IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'LyDoBaoCao')
                    ALTER TABLE SanPham ADD LyDoBaoCao NVARCHAR(500) NULL;
                IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'SoLanBaoCao')
                    ALTER TABLE SanPham ADD SoLanBaoCao INT NOT NULL DEFAULT 0;
                IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NgayBaoCao')
                    ALTER TABLE SanPham ADD NgayBaoCao DATETIME2 NULL;
                """, ct);
        }
        catch { }
    }

    [HttpGet("products")]
    public async Task<IActionResult> Products(CancellationToken ct)
    {
        await EnsureProductReportColumnsAsync(ct);
        return Reply(200, true, "Lấy danh sách truyện tranh thành công", await ProductRows(ct));
    }

    [HttpPut("products/{id:int}/approve")]
    public async Task<IActionResult> ApproveProduct(int id, CancellationToken ct)
    {
        await EnsureProductReportColumnsAsync(ct);
        var rows = await database.QueryAsync("""
            SELECT p.SanPhamId AS "SanPhamId", p.TenSanPham AS "TenSanPham", s.NguoiBanId AS "NguoiBanId",
                   COALESCE(u.HoTen, N'Người Bán') AS "TenNguoiBan",
                   COALESCE(u.Email, N'') AS "EmailNguoiBan"
            FROM SanPham p
            JOIN CuaHang s ON s.CuaHangId = p.CuaHangId
            LEFT JOIN NguoiDung u ON u.NguoiDungId = s.NguoiBanId
            WHERE p.SanPhamId = @id;
            """, ct, DatabaseService.P("id", id));
        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy truyện tranh.");

        var tenSp = DatabaseService.Text(rows[0], "TenSanPham");
        var sellerId = DatabaseService.Int(rows[0], "NguoiBanId");
        var sellerEmail = DatabaseService.Text(rows[0], "EmailNguoiBan");
        var sellerName = DatabaseService.Text(rows[0], "TenNguoiBan");

        await database.ExecuteAsync("""
            UPDATE SanPham SET TrangThai = 'DangBan', TrangThaiHoatDong = 1,
                NguoiDuyetId = @adminId, NgayDuyet = CURRENT_TIMESTAMP,
                LyDoTuChoi = NULL, BiBaoCao = 0, LyDoBaoCao = NULL, NgayCapNhat = CURRENT_TIMESTAMP
            WHERE SanPhamId = @id;
            """, ct, DatabaseService.P("adminId", AdminId), DatabaseService.P("id", id));

        await InsertAuditLog("DUYET_SAN_PHAM", $"Sản phẩm #{id} ({tenSp})", $"Duyệt/Xác nhận sản phẩm \"{tenSp}\" mở bán trên sàn.", ct);

        if (sellerId > 0)
        {
            await Notify(sellerId, "Sản phẩm được xác nhận mở bán",
                $"Tác phẩm \"{tenSp}\" của bạn đã được Admin kiểm tra và duy trì trạng thái mở bán tích cực trên sàn Bookora.",
                "KiemDuyet", id, ct);
        }

        if (!string.IsNullOrWhiteSpace(sellerEmail))
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    await emailService.SendProductApprovedEmailAsync(sellerEmail, sellerName, tenSp, id);
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[AdminUsersController] Lỗi gửi email duyệt sản phẩm #{id} ({sellerEmail}): {ex.Message}");
                }
            });
        }

        return Reply(200, true, $"Đã xác nhận mở bán sản phẩm \"{tenSp}\" thành công!");
    }

    [HttpPut("products/{id:int}/reject")]
    [HttpPut("products/{id:int}/lock")]
    public async Task<IActionResult> RejectProduct(int id, JsonElement body, CancellationToken ct)
    {
        var reason = StringOrNull(body, "reason")
                  ?? StringOrNull(body, "lyDoTuChoi")
                  ?? StringOrNull(body, "LyDoTuChoi")
                  ?? StringOrNull(body, "lyDoViPham")
                  ?? "Nội dung vi phạm quy định kiểm soát chất lượng của sàn Bookora.";

        var rows = await database.QueryAsync("""
            SELECT p.SanPhamId AS "SanPhamId", p.TenSanPham AS "TenSanPham", s.NguoiBanId AS "NguoiBanId",
                   COALESCE(u.HoTen, N'Người Bán') AS "TenNguoiBan",
                   COALESCE(u.Email, N'') AS "EmailNguoiBan"
            FROM SanPham p
            JOIN CuaHang s ON s.CuaHangId = p.CuaHangId
            LEFT JOIN NguoiDung u ON u.NguoiDungId = s.NguoiBanId
            WHERE p.SanPhamId = @id;
            """, ct, DatabaseService.P("id", id));

        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy truyện tranh.");

        var tenSp = DatabaseService.Text(rows[0], "TenSanPham");
        var sellerId = DatabaseService.Int(rows[0], "NguoiBanId");
        var sellerEmail = DatabaseService.Text(rows[0], "EmailNguoiBan");
        var sellerName = DatabaseService.Text(rows[0], "TenNguoiBan");

        var rowsAffected = await database.ExecuteAsync("""
            UPDATE SanPham SET TrangThai = 'Rejected', TrangThaiHoatDong = 0,
                NguoiDuyetId = @adminId, NgayDuyet = CURRENT_TIMESTAMP,
                LyDoTuChoi = @reason, BiBaoCao = 0, NgayCapNhat = CURRENT_TIMESTAMP
            WHERE SanPhamId = @id;
            """, ct, DatabaseService.P("reason", reason), DatabaseService.P("adminId", AdminId), DatabaseService.P("id", id));

        // 1. Ghi nhật ký hệ thống NhatKyHeThong (Audit Log)
        await InsertAuditLog("KHOA_SAN_PHAM_VI_PHAM", $"Sản phẩm #{id} ({tenSp})", $"Khóa sản phẩm vi phạm. Lý do: {reason}", ct);

        // 2. Gửi thông báo đến Người Bán (Seller)
        if (sellerId > 0)
        {
            await Notify(sellerId, "Sản phẩm bị khóa do vi phạm",
                $"Ấn phẩm \"{tenSp}\" đã bị Admin khóa/gỡ khỏi sàn do vi phạm quy định: {reason}. Vui lòng kiểm tra lại nội dung.",
                "KiemDuyet", id, ct);
        }

        if (!string.IsNullOrWhiteSpace(sellerEmail))
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    await emailService.SendProductRejectedEmailAsync(sellerEmail, sellerName, tenSp, id, reason);
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[AdminUsersController] Lỗi gửi email từ chối sản phẩm #{id} ({sellerEmail}): {ex.Message}");
                }
            });
        }

        return Reply(200, true, $"Đã khóa sản phẩm vi phạm \"{tenSp}\". Lý do: {reason}", new { SanPhamId = id, TenSanPham = tenSp, LyDoTuChoi = reason, TrangThai = "Rejected" });
    }

    [HttpPut("products/{id:int}/unlock")]
    public async Task<IActionResult> UnlockProduct(int id, CancellationToken ct)
    {
        await EnsureProductReportColumnsAsync(ct);
        var rows = await database.QueryAsync("""
            SELECT p.SanPhamId AS "SanPhamId", p.TenSanPham AS "TenSanPham", s.NguoiBanId AS "NguoiBanId"
            FROM SanPham p JOIN CuaHang s ON s.CuaHangId = p.CuaHangId WHERE p.SanPhamId = @id;
            """, ct, DatabaseService.P("id", id));

        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy truyện tranh.");

        var tenSp = DatabaseService.Text(rows[0], "TenSanPham");
        var sellerId = DatabaseService.Int(rows[0], "NguoiBanId");

        await database.ExecuteAsync("""
            UPDATE SanPham SET TrangThai = 'DangBan', TrangThaiHoatDong = 1,
                LyDoTuChoi = NULL, BiBaoCao = 0, LyDoBaoCao = NULL, NgayCapNhat = CURRENT_TIMESTAMP
            WHERE SanPhamId = @id;
            """, ct, DatabaseService.P("id", id));

        // 1. Ghi nhật ký hệ thống NhatKyHeThong (Audit Log)
        await InsertAuditLog("MO_KHOA_SAN_PHAM", $"Sản phẩm #{id} ({tenSp})", $"Mở khóa sản phẩm vi phạm sau khi đã xem xét/khắc phục.", ct);

        // 2. Gửi thông báo đến Người Bán (Seller)
        if (sellerId > 0)
        {
            await Notify(sellerId, "Sản phẩm đã được mở khóa",
                $"Ấn phẩm \"{tenSp}\" của bạn đã được Admin mở khóa thành công và tiếp tục mở bán bình thường trên sàn Bookora.",
                "KiemDuyet", id, ct);
        }

        return Reply(200, true, $"Đã mở khóa sản phẩm \"{tenSp}\" thành công!");
    }

    [HttpPut("products/{id:int}/dismiss-report")]
    public async Task<IActionResult> DismissProductReport(int id, CancellationToken ct)
    {
        await EnsureProductReportColumnsAsync(ct);
        var rows = await database.QueryAsync("""
            SELECT p.SanPhamId AS "SanPhamId", p.TenSanPham AS "TenSanPham", s.NguoiBanId AS "NguoiBanId"
            FROM SanPham p JOIN CuaHang s ON s.CuaHangId = p.CuaHangId WHERE p.SanPhamId = @id;
            """, ct, DatabaseService.P("id", id));

        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy truyện tranh.");
        var tenSp = DatabaseService.Text(rows[0], "TenSanPham");
        var sellerId = DatabaseService.Int(rows[0], "NguoiBanId");

        await database.ExecuteAsync("""
            UPDATE SanPham SET BiBaoCao = 0, LyDoBaoCao = NULL, NgayCapNhat = CURRENT_TIMESTAMP
            WHERE SanPhamId = @id;
            """, ct, DatabaseService.P("id", id));

        await InsertAuditLog("BAC_BO_BAO_CAO_SAN_PHAM", $"Sản phẩm #{id} ({tenSp})", $"Admin hậu kiểm: Bác bỏ báo cáo vi phạm, xác nhận sản phẩm hợp lệ tiếp tục mở bán.", ct);

        if (sellerId > 0)
        {
            await Notify(sellerId, "Báo cáo vi phạm đã được giải quyết",
                $"Sản phẩm \"{tenSp}\" của bạn đã được Admin hậu kiểm, xác nhận nội dung hợp lệ và gỡ bỏ cảnh báo vi phạm.",
                "KiemDuyet", id, ct);
        }

        return Reply(200, true, $"Đã bác bỏ báo cáo vi phạm cho sản phẩm \"{tenSp}\", duy trì trạng thái mở bán bình thường!");
    }

    [HttpPut("products/{id:int}/toggle-visibility")]
    public async Task<IActionResult> ToggleProduct(int id, CancellationToken ct)
    {
        var rows = await database.QueryAsync("""
            SELECT p.SanPhamId AS "SanPhamId", p.TenSanPham AS "TenSanPham", p.TrangThai AS "TrangThai",
                   p.TrangThaiHoatDong AS "TrangThaiHoatDong", s.NguoiBanId AS "NguoiBanId"
            FROM SanPham p JOIN CuaHang s ON s.CuaHangId = p.CuaHangId WHERE p.SanPhamId = @id;
            """, ct, DatabaseService.P("id", id));

        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy truyện tranh.");

        var currentActive = DatabaseService.Int(rows[0], "TrangThaiHoatDong") == 1;
        var tenSp = DatabaseService.Text(rows[0], "TenSanPham");
        var sellerId = DatabaseService.Int(rows[0], "NguoiBanId");

        var newActive = currentActive ? 0 : 1;
        var newStatus = currentActive ? "An" : "DangBan";

        await database.ExecuteAsync("""
            UPDATE SanPham SET
                TrangThai = @status,
                TrangThaiHoatDong = @active,
                NgayCapNhat = CURRENT_TIMESTAMP
            WHERE SanPhamId = @id;
            """, ct, DatabaseService.P("status", newStatus), DatabaseService.P("active", newActive), DatabaseService.P("id", id));

        var action = newActive == 1 ? "HIEN_SAN_PHAM" : "AN_SAN_PHAM";
        var detail = newActive == 1 ? $"Khôi phục hiển thị sản phẩm \"{tenSp}\" trên sàn." : $"Tạm ẩn sản phẩm \"{tenSp}\" khỏi sàn.";
        await InsertAuditLog(action, $"Sản phẩm #{id} ({tenSp})", detail, ct);

        if (sellerId > 0)
        {
            await Notify(sellerId,
                newActive == 1 ? "Ấn phẩm đã được mở hiển thị lại" : "Ấn phẩm đã được tạm ẩn",
                newActive == 1 ? $"Tác phẩm \"{tenSp}\" đã được Admin bật hiển thị lại trên sàn." : $"Tác phẩm \"{tenSp}\" đã được Admin tạm ẩn khỏi sàn.",
                "KiemDuyet", id, ct);
        }

        return Reply(200, true, detail);
    }

    [HttpPut("products/{id:int}/update")]
    public async Task<IActionResult> UpdateProduct(int id, JsonElement body, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE SanPham SET
                TenSanPham = COALESCE(@name, TenSanPham), TacGia = COALESCE(@author, TacGia),
                Gia = COALESCE(@price, Gia), GiaKhuyenMai = COALESCE(@salePrice, GiaKhuyenMai),
                SoLuongTon = COALESCE(@stock, SoLuongTon), DoTuoi = COALESCE(@age, DoTuoi),
                MoTa = COALESCE(@description, MoTa),
                TrangThaiHoatDong = COALESCE(@active, TrangThaiHoatDong),
                NgayCapNhat = CURRENT_TIMESTAMP
            WHERE SanPhamId = @id;
            """, ct, DatabaseService.P("name", StringOrNull(body, "TenSanPham")),
            DatabaseService.P("author", StringOrNull(body, "TacGia")),
            DatabaseService.P("price", DecimalOrNull(body, "Gia")),
            DatabaseService.P("salePrice", DecimalOrNull(body, "GiaKhuyenMai")),
            DatabaseService.P("stock", IntOrNull(body, "SoLuongTon")),
            DatabaseService.P("age", StringOrNull(body, "DoTuoi")),
            DatabaseService.P("description", StringOrNull(body, "MoTa")),
            DatabaseService.P("active", IntOrNull(body, "TrangThaiHoatDong")),
            DatabaseService.P("id", id));
        if (rowsAffected == 0) return Reply(404, false, "Không tìm thấy truyện tranh.");
        var rows = await database.QueryAsync("""
            SELECT SanPhamId AS "SanPhamId", TenSanPham AS "TenSanPham", CuaHangId AS "CuaHangId",
                   DanhMucId AS "DanhMucId", TacGia AS "TacGia", Gia AS "Gia",
                   GiaKhuyenMai AS "GiaKhuyenMai", SoLuongTon AS "SoLuongTon",
                   SoLuongDaBan AS "SoLuongDaBan", DoTuoi AS "DoTuoi", MoTa AS "MoTa",
                   TrangThai AS "TrangThai", TrangThaiHoatDong AS "TrangThaiHoatDong"
            FROM SanPham WHERE SanPhamId = @id;
            """, ct, DatabaseService.P("id", id));
        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy truyện tranh.");
        return Reply(200, true, $"Đã cập nhật thông tin và kho truyện \"{DatabaseService.Text(rows[0], "TenSanPham")}\".", rows[0]);
    }

    private async Task<IActionResult> SetProductStatus(int id, string status, int active, string message, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE SanPham SET TrangThai = @status, TrangThaiHoatDong = @active,
                NguoiDuyetId = CASE WHEN @status = 'Approved' OR @status = 'DaDuyet' THEN @adminId ELSE NguoiDuyetId END,
                NgayDuyet = CASE WHEN @status = 'Approved' OR @status = 'DaDuyet' THEN CURRENT_TIMESTAMP ELSE NgayDuyet END,
                LyDoTuChoi = CASE WHEN @status = 'Approved' OR @status = 'DaDuyet' THEN NULL ELSE LyDoTuChoi END,
                NgayCapNhat = CURRENT_TIMESTAMP
            WHERE SanPhamId = @id;
            """, ct, DatabaseService.P("status", status), DatabaseService.P("active", active), DatabaseService.P("adminId", AdminId), DatabaseService.P("id", id));
        if (rowsAffected == 0) return Reply(404, false, "Không tìm thấy truyện tranh.");
        var rows = await database.QueryAsync("""
            SELECT SanPhamId AS "SanPhamId", TenSanPham AS "TenSanPham", CuaHangId AS "CuaHangId",
                   DanhMucId AS "DanhMucId", TacGia AS "TacGia", Gia AS "Gia",
                   GiaKhuyenMai AS "GiaKhuyenMai", SoLuongTon AS "SoLuongTon",
                   SoLuongDaBan AS "SoLuongDaBan", MoTa AS "MoTa", TrangThai AS "TrangThai",
                   TrangThaiHoatDong AS "TrangThaiHoatDong", LyDoTuChoi AS "LyDoTuChoi"
            FROM SanPham WHERE SanPhamId = @id;
            """, ct, DatabaseService.P("id", id));
        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy truyện tranh.");
        var verb = (status == "Approved" || status == "DaDuyet") ? "lên sàn" : "bởi Admin";
        return Reply(200, true, $"{message} \"{DatabaseService.Text(rows[0], "TenSanPham")}\" {verb}!", rows[0]);
    }

    private async Task<List<Dictionary<string, object?>>> ProductRows(CancellationToken ct) =>
        await database.QueryAsync("""
            SELECT p.SanPhamId AS "SanPhamId", p.CuaHangId AS "CuaHangId", p.DanhMucId AS "DanhMucId",
                   p.TenSanPham AS "TenSanPham", p.TacGia AS "TacGia", p.NhaXuatBan AS "NhaXuatBan",
                   p.ISBN AS "ISBN", p.SoTap AS "SoTap", p.MoTa AS "MoTa", p.Gia AS "Gia",
                   p.GiaKhuyenMai AS "GiaKhuyenMai", p.SoLuongTon AS "SoLuongTon",
                   p.SoLuongDaBan AS "SoLuongDaBan", p.DoTuoi AS "DoTuoi", p.NgonNgu AS "NgonNgu",
                   p.HinhThuc AS "HinhThuc", p.TinhTrang AS "TinhTrang", p.PhienBan AS "PhienBan",
                   p.NguongCanhBao AS "NguongCanhBao", p.LyDoTuChoi AS "LyDoTuChoi",
                   p.KhoiLuong AS "KhoiLuong", p.KichThuoc AS "KichThuoc",
                   p.TrangThai AS "TrangThai",
                   p.TrangThaiHoatDong AS "TrangThaiHoatDong", p.NgayTao AS "NgayTao",
                   d.TenDanhMuc AS "TenDanhMuc", s.TenCuaHang AS "TenCuaHang",
                   ISNULL(p.BiBaoCao, 0) AS "BiBaoCao",
                   p.LyDoBaoCao AS "LyDoBaoCao",
                   ISNULL(p.SoLanBaoCao, 0) AS "SoLanBaoCao",
                   p.NgayBaoCao AS "NgayBaoCao",
                   (SELECT DuongDanAnh FROM HinhAnhSanPham a WHERE a.SanPhamId = p.SanPhamId
                    ORDER BY LaAnhChinh DESC, HinhAnhId LIMIT 1) AS "DuongDanAnh"
            FROM SanPham p JOIN DanhMuc d ON d.DanhMucId = p.DanhMucId
            JOIN CuaHang s ON s.CuaHangId = p.CuaHangId ORDER BY p.SanPhamId DESC;
            """, ct);

    private async Task<List<Dictionary<string, object?>>> OrdersForUser(int userId, CancellationToken ct) =>
        await database.QueryAsync("""
            SELECT o.DonHangId AS "DonHangId", o.NguoiDungId AS "NguoiDungId", o.CuaHangId AS "CuaHangId",
                   o.TenNguoiNhan AS "TenNguoiNhan", o.SoDienThoaiNhan AS "SoDienThoaiNhan",
                   o.DiaChiGiaoHang AS "DiaChiGiaoHang", o.TongTienHang AS "TongTienHang",
                   o.PhiVanChuyen AS "PhiVanChuyen", o.SoTienGiam AS "SoTienGiam", o.TongTien AS "TongTien",
                   o.PhuongThucThanhToan AS "PhuongThucThanhToan", o.TrangThaiThanhToan AS "TrangThaiThanhToan",
                   o.TrangThaiDonHang AS "TrangThaiDonHang", o.NgayDat AS "NgayDat",
                   s.TenCuaHang AS "TenCuaHang",
                   (SELECT COALESCE(JSON_ARRAYAGG(JSON_OBJECT(
                       'ChiTietDonHangId', d.ChiTietDonHangId, 'SanPhamId', d.SanPhamId,
                       'TenSanPham', d.TenSanPham, 'SoLuong', d.SoLuong, 'DonGia', d.DonGia,
                       'ThanhTien', d.ThanhTien
                   )), JSON_ARRAY()) FROM ChiTietDonHang d WHERE d.DonHangId = o.DonHangId) AS "ChiTiet"
            FROM DonHang o JOIN CuaHang s ON s.CuaHangId = o.CuaHangId
            WHERE o.NguoiDungId = @id
            ORDER BY o.DonHangId DESC;
            """, ct, DatabaseService.P("id", userId));

    private async Task<Dictionary<string, object?>?> UserRow(int id, CancellationToken ct) =>
        (await database.QueryAsync("""
            SELECT NguoiDungId AS "NguoiDungId", HoTen AS "HoTen", Email AS "Email", MatKhau AS "MatKhau",
                   SoDienThoai AS "SoDienThoai", AnhDaiDien AS "AnhDaiDien", VaiTro AS "VaiTro",
                   TrangThai AS "TrangThai", TrangThaiNguoiBan AS "TrangThaiNguoiBan",
                   EmailDaXacThuc AS "EmailDaXacThuc", NgayTao AS "NgayTao", DaXoa AS "DaXoa"
            FROM NguoiDung WHERE NguoiDungId = @id AND (DaXoa = 0 OR DaXoa IS NULL);
            """, ct, DatabaseService.P("id", id))).FirstOrDefault();

    private async Task Notify(int userId, string title, string content, string type, int referenceId, CancellationToken ct) =>
        await database.ExecuteAsync("""
            INSERT INTO ThongBao (NguoiDungId, TieuDe, NoiDung, LoaiThongBao, MaThamChieu, DaDoc)
            VALUES (@userId, @title, @content, @type, @referenceId, 0);
            """, ct, DatabaseService.P("userId", userId), DatabaseService.P("title", title),
            DatabaseService.P("content", content), DatabaseService.P("type", type), DatabaseService.P("referenceId", referenceId));

    private async Task InsertAuditLog(string action, string target, string details, CancellationToken ct)
    {
        try
        {
            var adminUser = await UserRow(AdminId, ct);
            var adminEmail = adminUser != null ? DatabaseService.Text(adminUser, "Email") : (User.FindFirst(System.Security.Claims.ClaimTypes.Email)?.Value ?? "admin@bookora.com");
            var adminName = adminUser != null ? DatabaseService.Text(adminUser, "HoTen") : "Quản trị viên";
            var ipAddress = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";

            await database.ExecuteAsync("""
                INSERT INTO NhatKyHeThong (AdminId, AdminEmail, AdminName, HanhDong, DoiTuongTacDong, ChiTietThayDoi, IpAddress, NgayTao)
                VALUES (@adminId, @email, @name, @action, @target, @details, @ip, CURRENT_TIMESTAMP);
                """, ct,
                DatabaseService.P("adminId", AdminId),
                DatabaseService.P("email", adminEmail),
                DatabaseService.P("name", adminName),
                DatabaseService.P("action", action),
                DatabaseService.P("target", target),
                DatabaseService.P("details", details),
                DatabaseService.P("ip", ipAddress));
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Audit Log Warning]: {ex.Message}");
        }
    }

    private static string NormalizeRole(string? role) => role switch
    {
        "Seller" => "NguoiBan",
        "Customer" => "KhachHang",
        "KhachHang" or "NguoiBan" or "Admin" => role,
        _ => "",
    };

    private int AdminId
    {
        get
        {
            var raw = User.FindFirst("userId")?.Value 
                   ?? User.FindFirst("sub")?.Value 
                   ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            return int.TryParse(raw, out var id) && id > 0 ? id : 1;
        }
    }

    private IActionResult Reply(int status, bool success, string message, object? data = null) =>
        StatusCode(status, new { success, message, data });

    private static JsonElement? Property(JsonElement body, string name) =>
        body.ValueKind == JsonValueKind.Object
            ? body.EnumerateObject().FirstOrDefault(p => string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase)).Value
            : null;

    private static string String(JsonElement body, string name) => StringOrNull(body, name) ?? "";

    private static string? StringOrNull(JsonElement body, string name)
    {
        var value = Property(body, name);
        return value is null || value.Value.ValueKind == JsonValueKind.Null ? null
            : value.Value.ValueKind == JsonValueKind.String ? value.Value.GetString()
            : value.Value.ToString();
    }

    private static int? IntOrNull(JsonElement body, string name) =>
        int.TryParse(StringOrNull(body, name), out var value) ? value : null;

    private static decimal? DecimalOrNull(JsonElement body, string name) =>
        decimal.TryParse(StringOrNull(body, name), System.Globalization.NumberStyles.Number,
            System.Globalization.CultureInfo.InvariantCulture, out var value) ? value : null;
}
