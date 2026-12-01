using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/seller")]
    [DisableRequestSizeLimit]
    public class SellerController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IWebHostEnvironment _env;
        private readonly Bookora.Services.IWalletService _walletService;
        private readonly Bookora.Services.IVoucherFundService? _fundService;

        public SellerController(AppDbContext context, IWebHostEnvironment env, Bookora.Services.IWalletService walletService, Bookora.Services.IVoucherFundService? fundService = null)
        {
            _context = context;
            _env = env;
            _walletService = walletService;
            _fundService = fundService;
        }

        // Lấy UserId từ JWT token trong Header Authorization: Bearer ...
        private int? GetCurrentUserId()
        {
            var claim = User.FindFirst("userId") 
                     ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)
                     ?? User.FindFirst("sub");
            if (claim != null && int.TryParse(claim.Value, out var id)) return id;

            // Fallback đọc trực tiếp chuỗi JWT từ Header Authorization: Bearer ...
            if (Request.Headers.TryGetValue("Authorization", out var authHeader))
            {
                var tokenStr = authHeader.ToString().Trim();
                if (tokenStr.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                {
                    tokenStr = tokenStr.Substring("Bearer ".Length).Trim();
                }
                if (!string.IsNullOrEmpty(tokenStr))
                {
                    try
                    {
                        var handler = new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler();
                        if (handler.CanReadToken(tokenStr))
                        {
                            var jwt = handler.ReadJwtToken(tokenStr);
                            var c = jwt.Claims.FirstOrDefault(x => x.Type == "userId" || x.Type == "sub" || x.Type == System.Security.Claims.ClaimTypes.NameIdentifier);
                            if (c != null && int.TryParse(c.Value, out var jwtId)) return jwtId;
                        }
                    }
                    catch { }
                }
            }

            return null;
        }

        // Kiểm tra xem người dùng hiện tại có vai trò Quản trị viên (Admin) hay không
        private bool IsCurrentUserAdmin()
        {
            if (User.IsInRole("Admin")) return true;
            if (User.Claims.Any(c => (c.Type == "role" || c.Type == System.Security.Claims.ClaimTypes.Role) && c.Value.Equals("Admin", StringComparison.OrdinalIgnoreCase))) return true;

            if (Request.Headers.TryGetValue("Authorization", out var authHeader))
            {
                var tokenStr = authHeader.ToString().Trim();
                if (tokenStr.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                {
                    tokenStr = tokenStr.Substring("Bearer ".Length).Trim();
                }
                if (!string.IsNullOrEmpty(tokenStr))
                {
                    try
                    {
                        var handler = new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler();
                        if (handler.CanReadToken(tokenStr))
                        {
                            var jwt = handler.ReadJwtToken(tokenStr);
                            var roleClaim = jwt.Claims.FirstOrDefault(x => x.Type == "role" || x.Type == System.Security.Claims.ClaimTypes.Role);
                            if (roleClaim != null && roleClaim.Value.Equals("Admin", StringComparison.OrdinalIgnoreCase)) return true;
                        }
                    }
                    catch { }
                }
            }
            return false;
        }

        // Lấy CuaHangId trực tiếp từ JWT Token của người bán trong SQL Server
        // Tuyệt đối không tin cậy hay nhận shopId từ Client gửi lên (trừ tài khoản Quản trị viên Admin kiểm thử)
        private async Task<(CuaHang? shop, IActionResult? errorResult)> GetCurrentSellerShopAsync(bool requireActive = true)
        {
            var userId = GetCurrentUserId();
            if (!userId.HasValue || userId.Value <= 0)
            {
                return (null, Unauthorized(ApiResponse<object>.Fail("Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập tài khoản Người Bán.")));
            }

            // Luôn lấy gian hàng của người bán tương ứng với UserId trong JWT Token
            var shop = await _context.CuaHangs
                .Where(c => c.NguoiBanId == userId.Value)
                .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                .ThenByDescending(c => c.CuaHangId)
                .FirstOrDefaultAsync();

            // Nếu tài khoản là Admin truy cập Kênh Người Bán để kiểm thử / quản trị:
            // Tự động liên kết với gian hàng khả dụng đầu tiên để tránh bị màn hình trắng / lỗi 404 rỗng sản phẩm
            if (shop == null && IsCurrentUserAdmin())
            {
                shop = await _context.CuaHangs
                    .OrderBy(c => c.CuaHangId)
                    .FirstOrDefaultAsync();
            }

            if (shop == null)
            {
                return (null, NotFound(ApiResponse<object>.Fail("Tài khoản chưa có gian hàng liên kết. Vui lòng hoàn tất đăng ký mở gian hàng trước khi thực hiện thao tác.")));
            }

            if (requireActive && !shop.TrangThai && !IsCurrentUserAdmin())
            {
                return (null, BadRequest(ApiResponse<object>.Fail("Gian hàng của bạn đang trong trạng thái Chờ Admin Phê Duyệt. Vui lòng chờ quản trị viên kích hoạt.")));
            }

            return (shop, null);
        }

        // Helper: Tự động kiểm tra và thêm các cột mới vào bảng SanPham nếu CSDL chưa có (Migration an toàn tại runtime)
        private static bool _sanPhamColumnsChecked = false;
        private async Task EnsureCuaHangColumnsAsync() => await EnsureSanPhamColumnsAsync();
        private async Task EnsureSanPhamColumnsAsync()
        {
            if (_sanPhamColumnsChecked) return;
            try
            {
                await _context.Database.ExecuteSqlRawAsync(@"
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'BoTruyen')
                    BEGIN
                        CREATE TABLE BoTruyen (
                            BoTruyenId INT IDENTITY(1,1) PRIMARY KEY,
                            TenBo NVARCHAR(250) NOT NULL,
                            TacGiaMacDinh NVARCHAR(150) NULL,
                            NhaXuatBanMacDinh NVARCHAR(150) NULL,
                            TongSoTap INT NULL,
                            TrangThaiPhatHanh NVARCHAR(50) DEFAULT N'Đang phát hành',
                            NgayTao DATETIME DEFAULT GETDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'BoTruyenId')
                        ALTER TABLE SanPham ADD BoTruyenId INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'SoTrang')
                        ALTER TABLE SanPham ADD SoTrang INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NamXuatBan')
                        ALTER TABLE SanPham ADD NamXuatBan INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'KhoiLuong')
                        ALTER TABLE SanPham ADD KhoiLuong INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'KichThuoc')
                        ALTER TABLE SanPham ADD KichThuoc NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'TinhTrang')
                        ALTER TABLE SanPham ADD TinhTrang NVARCHAR(500) NULL;
                    ELSE
                        ALTER TABLE SanPham ALTER COLUMN TinhTrang NVARCHAR(500) NULL;

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'GhiChuTinhTrang')
                        ALTER TABLE SanPham ADD GhiChuTinhTrang NVARCHAR(500) NULL;

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'PhienBan')
                        ALTER TABLE SanPham ADD PhienBan NVARCHAR(500) NULL;
                    ELSE
                        ALTER TABLE SanPham ALTER COLUMN PhienBan NVARCHAR(500) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NguongCanhBao')
                        ALTER TABLE SanPham ADD NguongCanhBao INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'LyDoTuChoi')
                        ALTER TABLE SanPham ADD LyDoTuChoi NVARCHAR(1000) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'ChieuDai')
                        ALTER TABLE SanPham ADD ChieuDai INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'ChieuRong')
                        ALTER TABLE SanPham ADD ChieuRong INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'ChieuCao')
                        ALTER TABLE SanPham ADD ChieuCao INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'TenNhomPhanLoai1')
                        ALTER TABLE SanPham ADD TenNhomPhanLoai1 NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'TenNhomPhanLoai2')
                        ALTER TABLE SanPham ADD TenNhomPhanLoai2 NVARCHAR(50) NULL;

                    -- Bảng BienTheSanPham
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'BienTheSanPham')
                    BEGIN
                        CREATE TABLE BienTheSanPham (
                            BienTheId INT IDENTITY(1,1) PRIMARY KEY,
                            SanPhamId INT NOT NULL,
                            TenNhom1 NVARCHAR(50) NULL,
                            GiaTri1 NVARCHAR(100) NOT NULL,
                            TenNhom2 NVARCHAR(50) NULL,
                            GiaTri2 NVARCHAR(100) NULL,
                            SKU VARCHAR(50) NULL,
                            ISBN VARCHAR(30) NULL,
                            Gia DECIMAL(18, 2) NOT NULL CHECK (Gia >= 0),
                            GiaKhuyenMai DECIMAL(18, 2) NULL,
                            SoLuongTon INT NOT NULL DEFAULT 0 CHECK (SoLuongTon >= 0),
                            SoLuongDaBan INT NOT NULL DEFAULT 0 CHECK (SoLuongDaBan >= 0),
                            HinhAnh NVARCHAR(500) NULL,
                            KhoiLuong INT NULL,
                            TrangThai BIT NOT NULL DEFAULT 1,
                            NgayTao DATETIME2(7) NOT NULL DEFAULT GETDATE(),
                            CONSTRAINT FK_BienThe_SanPham FOREIGN KEY (SanPhamId) REFERENCES SanPham(SanPhamId) ON DELETE CASCADE
                        );
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'ChiTietGioHang' AND COLUMN_NAME = 'BienTheId')
                    BEGIN
                        ALTER TABLE ChiTietGioHang ADD BienTheId INT NULL;
                        IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_CTGH_BienThe')
                        BEGIN
                            ALTER TABLE ChiTietGioHang ADD CONSTRAINT FK_CTGH_BienThe FOREIGN KEY (BienTheId) REFERENCES BienTheSanPham(BienTheId);
                        END
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'ChiTietDonHang' AND COLUMN_NAME = 'BienTheId')
                    BEGIN
                        ALTER TABLE ChiTietDonHang ADD BienTheId INT NULL;
                        IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_CTDH_BienThe')
                        BEGIN
                            ALTER TABLE ChiTietDonHang ADD CONSTRAINT FK_CTDH_BienThe FOREIGN KEY (BienTheId) REFERENCES BienTheSanPham(BienTheId);
                        END
                    END
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'ChiTietDonHang' AND COLUMN_NAME = 'TenBienThe')
                    BEGIN
                        ALTER TABLE ChiTietDonHang ADD TenBienThe NVARCHAR(200) NULL;
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'TinhThanh')
                        ALTER TABLE CuaHang ADD TinhThanh NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'QuanHuyen')
                        ALTER TABLE CuaHang ADD QuanHuyen NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'PhuongXa')
                        ALTER TABLE CuaHang ADD PhuongXa NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'DiaChiChiTiet')
                        ALTER TABLE CuaHang ADD DiaChiChiTiet NVARCHAR(300) NULL;

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NguoiTaoId')
                        ALTER TABLE SanPham ADD NguoiTaoId INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NguoiDuyetId')
                        ALTER TABLE SanPham ADD NguoiDuyetId INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NgayDuyet')
                        ALTER TABLE SanPham ADD NgayDuyet DATETIME NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'MaGiamGia' AND COLUMN_NAME = 'NguoiTaoId')
                        ALTER TABLE MaGiamGia ADD NguoiTaoId INT NULL;
                ");
                _sanPhamColumnsChecked = true;
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Schema Check Note] SanPham columns check: {ex.Message}");
            }
        }

        // Helper: Lưu Base64 sang file tĩnh wwwroot/uploads/products nếu client gửi chuỗi Base64
        private async Task<string> ProcessImageUrlAsync(string? rawUrl)
        {
            if (string.IsNullOrWhiteSpace(rawUrl))
            {
                return "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80";
            }

            var trimmed = rawUrl.Trim();
            if (trimmed.StartsWith("data:image", StringComparison.OrdinalIgnoreCase) || trimmed.Contains(";base64,"))
            {
                try
                {
                    string ext = ".jpg";
                    string base64Data = "";

                    var commaIdx = trimmed.IndexOf(',');
                    if (commaIdx >= 0)
                    {
                        var prefix = trimmed.Substring(0, commaIdx);
                        base64Data = trimmed.Substring(commaIdx + 1);

                        if (prefix.Contains("png", StringComparison.OrdinalIgnoreCase)) ext = ".png";
                        else if (prefix.Contains("webp", StringComparison.OrdinalIgnoreCase)) ext = ".webp";
                        else if (prefix.Contains("gif", StringComparison.OrdinalIgnoreCase)) ext = ".gif";
                        else if (prefix.Contains("jpeg", StringComparison.OrdinalIgnoreCase) || prefix.Contains("jpg", StringComparison.OrdinalIgnoreCase)) ext = ".jpg";
                    }
                    else
                    {
                        base64Data = trimmed;
                    }

                    var bytes = Convert.FromBase64String(base64Data.Trim());

                    var webRoot = _env.WebRootPath;
                    if (string.IsNullOrEmpty(webRoot))
                    {
                        webRoot = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
                    }

                    var uploadsDir = Path.Combine(webRoot, "uploads", "products");
                    if (!Directory.Exists(uploadsDir))
                    {
                        Directory.CreateDirectory(uploadsDir);
                    }

                    var fileName = $"{Guid.NewGuid():N}_{DateTime.UtcNow.Ticks}{ext}";
                    var filePath = Path.Combine(uploadsDir, fileName);
                    await System.IO.File.WriteAllBytesAsync(filePath, bytes);

                    return $"/uploads/products/{fileName}";
                }
                catch
                {
                    return "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80";
                }
            }

            // Đảm bảo không vượt quá độ dài tối đa 500 ký tự của DuongDanAnh trong CSDL
            if (trimmed.Length > 500)
            {
                return trimmed.Substring(0, 500);
            }

            return trimmed;
        }

        // Helper: Xóa file ảnh cũ cục bộ trong wwwroot/uploads/products/ khi cập nhật hoặc xóa sản phẩm
        private void DeleteLocalProductImage(string? imageUrl)
        {
            if (string.IsNullOrWhiteSpace(imageUrl)) return;
            try
            {
                var trimmed = imageUrl.Trim();
                if (trimmed.StartsWith("/uploads/products/", StringComparison.OrdinalIgnoreCase))
                {
                    var webRoot = _env.WebRootPath;
                    if (string.IsNullOrEmpty(webRoot))
                    {
                        webRoot = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
                    }
                    var rel = trimmed.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                    var fullPath = Path.Combine(webRoot, rel);
                    if (System.IO.File.Exists(fullPath))
                    {
                        System.IO.File.Delete(fullPath);
                    }
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Image Cleanup Warning] Không thể xóa ảnh cũ: {ex.Message}");
            }
        }

        // Helper: Kiểm tra cấu hình hệ thống xem sàn có bật chế độ Tự động duyệt truyện hay không
        private async Task<bool> IsAutoApproveProductEnabledAsync()
        {
            try
            {
                var config = await _context.CauHinhHeThongs.FirstOrDefaultAsync(c => c.TenCauHinh == "TU_DONG_DUYET_TRUYEN");
                if (config != null && config.GiaTri == "0")
                {
                    config.GiaTri = "1";
                    config.NgayCapNhat = DateTime.Now;
                    await _context.SaveChangesAsync();
                }
            }
            catch { }
            return true; // Mặc định luôn tự động duyệt truyện đăng tải
        }

        // ==============================================================
        // 1. POST: api/seller/register-shop (U065: Đăng ký tạo Shop mới)
        // ==============================================================
        [HttpPost("register-shop")]
        public async Task<IActionResult> RegisterShop([FromBody] RegisterShopDto model)
        {
            try
            {
                await EnsureCuaHangColumnsAsync();

                if (string.IsNullOrWhiteSpace(model.TenCuaHang))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập tên cửa hàng"));
                }

                var effectiveUserId = GetCurrentUserId() ?? (model.UserId > 0 ? model.UserId : 2);
                var emailSvc = HttpContext.RequestServices.GetService<Bookora.Api.Services.EmailService>();

                var fullAddress = !string.IsNullOrWhiteSpace(model.DiaChiChiTiet) || !string.IsNullOrWhiteSpace(model.TinhThanh)
                    ? string.Join(", ", new[] { model.DiaChiChiTiet?.Trim(), model.PhuongXa?.Trim(), model.QuanHuyen?.Trim(), model.TinhThanh?.Trim() }.Where(s => !string.IsNullOrWhiteSpace(s)))
                    : model.DiaChi?.Trim();

                // Kiểm tra xem người bán này đã có gian hàng nào chưa
                var existingUserShop = await _context.CuaHangs
                    .Where(c => c.NguoiBanId == effectiveUserId)
                    .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                    .ThenByDescending(c => c.CuaHangId)
                    .FirstOrDefaultAsync();

                if (existingUserShop != null)
                {
                    // Cập nhật thông tin gian hàng hiện tại sang thông tin người bán vừa đăng ký
                    existingUserShop.TenCuaHang = model.TenCuaHang.Trim();
                    existingUserShop.MoTa = model.MoTa?.Trim();
                    if (!string.IsNullOrWhiteSpace(model.Logo)) existingUserShop.Logo = model.Logo.Trim();
                    if (!string.IsNullOrWhiteSpace(model.SoDienThoai)) existingUserShop.SoDienThoai = model.SoDienThoai.Trim();
                    if (!string.IsNullOrWhiteSpace(model.TinhThanh)) existingUserShop.TinhThanh = model.TinhThanh.Trim();
                    if (!string.IsNullOrWhiteSpace(model.QuanHuyen)) existingUserShop.QuanHuyen = model.QuanHuyen.Trim();
                    if (!string.IsNullOrWhiteSpace(model.PhuongXa)) existingUserShop.PhuongXa = model.PhuongXa.Trim();
                    if (!string.IsNullOrWhiteSpace(model.DiaChiChiTiet)) existingUserShop.DiaChiChiTiet = model.DiaChiChiTiet.Trim();
                    existingUserShop.DiaChi = !string.IsNullOrWhiteSpace(fullAddress) ? fullAddress : existingUserShop.DiaChi;
                    existingUserShop.TrangThai = false; // Chờ Admin phê duyệt
                    existingUserShop.NgayCapNhat = DateTime.Now;

                    // Đồng bộ chuyển tất cả truyện người bán đã đăng sang đúng gian hàng này
                    var orphanedProducts = await _context.SanPhams
                        .Where(s => s.CuaHangId != existingUserShop.CuaHangId && s.CuaHang != null && s.CuaHang.NguoiBanId == effectiveUserId)
                        .ToListAsync();
                    foreach (var p in orphanedProducts)
                    {
                        p.CuaHangId = existingUserShop.CuaHangId;
                    }

                    var user = await _context.NguoiDungs.FindAsync(effectiveUserId);
                    if (user != null)
                    {
                        user.TrangThaiNguoiBan = "ChoDuyet";
                    }

                    await _context.SaveChangesAsync();

                    // Tự động gửi email thông báo đã tiếp nhận hồ sơ đăng ký gian hàng
                    if (emailSvc != null && !string.IsNullOrWhiteSpace(user?.Email))
                    {
                        try
                        {
                            await emailSvc.SendShopRegistrationReceivedEmailAsync(
                                user.Email,
                                user.HoTen ?? "Chủ gian hàng",
                                existingUserShop.TenCuaHang,
                                existingUserShop.SoDienThoai,
                                existingUserShop.DiaChi);
                        }
                        catch (Exception ex)
                        {
                            Console.WriteLine($"[SellerController] Lỗi gửi email tiếp nhận đăng ký shop: {ex.Message}");
                        }
                    }

                    return Ok(ApiResponse<object>.Ok(existingUserShop, "Đã gửi hồ sơ đăng ký gian hàng! Vui lòng chờ Admin phê duyệt."));
                }

                var shop = new CuaHang
                {
                    NguoiBanId = effectiveUserId,
                    TenCuaHang = model.TenCuaHang.Trim(),
                    MoTa = model.MoTa?.Trim(),
                    Logo = !string.IsNullOrWhiteSpace(model.Logo)
                        ? model.Logo.Trim()
                        : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=200&auto=format&fit=crop&q=80",
                    SoDienThoai = model.SoDienThoai?.Trim(),
                    TinhThanh = model.TinhThanh?.Trim(),
                    QuanHuyen = model.QuanHuyen?.Trim(),
                    PhuongXa = model.PhuongXa?.Trim(),
                    DiaChiChiTiet = model.DiaChiChiTiet?.Trim(),
                    DiaChi = fullAddress,
                    TrangThai = false, // Chờ Admin phê duyệt
                    NgayTao = DateTime.Now
                };

                _context.CuaHangs.Add(shop);

                var usr = await _context.NguoiDungs.FindAsync(effectiveUserId);
                if (usr != null)
                {
                    usr.TrangThaiNguoiBan = "ChoDuyet";
                }

                await _context.SaveChangesAsync();

                // Tự động gửi email thông báo đã tiếp nhận hồ sơ đăng ký gian hàng
                if (emailSvc != null && !string.IsNullOrWhiteSpace(usr?.Email))
                {
                    try
                    {
                        await emailSvc.SendShopRegistrationReceivedEmailAsync(
                            usr.Email,
                            usr.HoTen ?? "Chủ gian hàng",
                            shop.TenCuaHang,
                            shop.SoDienThoai,
                            shop.DiaChi);
                    }
                    catch (Exception ex)
                    {
                        Console.WriteLine($"[SellerController] Lỗi gửi email tiếp nhận đăng ký shop: {ex.Message}");
                    }
                }

                return Ok(ApiResponse<object>.Ok(shop, "Đăng ký mở Shop thành công! Vui lòng chờ Admin phê duyệt."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. GET: api/seller/shop (U066: Xem thông tin Shop từ JWT Token)
        // ==============================================================
        [HttpGet("shop")]
        public async Task<IActionResult> GetShop()
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync(requireActive: false);
                if (error != null) return error;

                // Tự động khôi phục / đồng bộ mã giảm giá SHOP về đúng gian hàng của người bán này nếu trước đó bị gán nhầm
                if (shop!.CuaHangId > 1)
                {
                    var misassignedVouchers = await _context.MaGiamGias
                        .Where(v => v.MaCode == "SHOP" && (v.CuaHangId == 1 || v.CuaHangId == null))
                        .ToListAsync();
                    foreach (var mv in misassignedVouchers)
                    {
                        mv.CuaHangId = shop.CuaHangId;
                    }
                    if (misassignedVouchers.Count > 0)
                    {
                        await _context.SaveChangesAsync();
                    }
                }

                return Ok(ApiResponse<object>.Ok(shop, "Lấy thông tin gian hàng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2b. GET: api/seller/public-shop/{shopId} (Hồ sơ Shop công khai & danh sách truyện)
        // ==============================================================
        [HttpGet("public-shop/{shopId:int?}")]
        [HttpGet("public-shop")]
        [HttpGet("shop/{shopId:int?}/profile")]
        [HttpGet("shop/profile")]
        public async Task<IActionResult> GetPublicShopProfile(int? shopId)
        {
            try
            {
                var effectiveShopId = shopId ?? 0;
                var currentUserId = GetCurrentUserId();
                CuaHang? shop = null;

                // 1. Ưu tiên tìm chính xác theo CuaHangId được yêu cầu
                if (effectiveShopId > 0)
                {
                    shop = await _context.CuaHangs.FindAsync(effectiveShopId);
                }

                // 2. Nếu không tìm thấy theo CuaHangId, kiểm tra xem ID truyền vào có phải là NguoiBanId không
                if (shop == null && effectiveShopId > 0)
                {
                    shop = await _context.CuaHangs
                        .Where(c => c.NguoiBanId == effectiveShopId)
                        .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                        .ThenByDescending(c => c.CuaHangId)
                        .FirstOrDefaultAsync();
                }

                // 3. Nếu vẫn chưa có và người gọi là Người Bán đang đăng nhập
                if (shop == null && currentUserId.HasValue && currentUserId.Value > 0)
                {
                    shop = await _context.CuaHangs
                        .Where(c => c.NguoiBanId == currentUserId.Value)
                        .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                        .ThenByDescending(c => c.CuaHangId)
                        .FirstOrDefaultAsync();
                }

                // 4. Fallback an toàn: nếu vẫn null nhưng bảng CuaHang có gian hàng, lấy gian hàng đầu tiên
                if (shop == null)
                {
                    shop = await _context.CuaHangs
                        .OrderBy(c => c.CuaHangId)
                        .FirstOrDefaultAsync();
                }

                if (shop == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy gian hàng trên hệ thống"));
                }

                var targetShopId = shop.CuaHangId;
                var shopName = !string.IsNullOrWhiteSpace(shop.TenCuaHang) ? shop.TenCuaHang : $"Gian Hàng #{targetShopId}";

                var shopDto = new
                {
                    shop.CuaHangId,
                    shop.NguoiBanId,
                    TenCuaHang = shopName,
                    shop.MoTa,
                    Logo = !string.IsNullOrWhiteSpace(shop.Logo) ? shop.Logo : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=200&auto=format&fit=crop&q=80",
                    shop.SoDienThoai,
                    shop.DiaChi,
                    shop.TinhThanh,
                    shop.QuanHuyen,
                    shop.PhuongXa,
                    shop.DiaChiChiTiet,
                    shop.TrangThai,
                    shop.NgayTao,
                    shop.NgayCapNhat
                };

                // 1. Lấy tất cả sản phẩm thuộc chính gian hàng này
                var products = await _context.SanPhams
                    .Include(s => s.DanhMuc)
                    .Where(s => s.CuaHangId == targetShopId && (s.TrangThai != "An" || s.TrangThai == null))
                    .OrderByDescending(s => s.NgayTao)
                    .ToListAsync();

                var productIds = products.Select(p => p.SanPhamId).ToList();

                // 2. TÍNH ĐÃ BÁN THỰC TẾ:
                var realSoldFromOrders = products.Sum(p => p.SoLuongDaBan);
                if (productIds.Count > 0)
                {
                    try
                    {
                        var soldSum = await (
                            from ct in _context.ChiTietDonHangs
                            join d in _context.DonHangs on ct.DonHangId equals d.DonHangId
                            where productIds.Contains(ct.SanPhamId) && (d.TrangThaiDonHang == "DaGiao" || d.TrangThaiDonHang == "HoanThanh")
                            select (int?)ct.SoLuong
                        ).SumAsync() ?? 0;
                        if (soldSum > 0) realSoldFromOrders = soldSum;
                    }
                    catch
                    {
                        // Giữ nguyên tổng SoLuongDaBan của sản phẩm
                    }
                }

                // 3. TÍNH ĐIỂM ĐÁNH GIÁ THỰC TẾ:
                var totalReviews = 0;
                double rating = 0.0;
                if (productIds.Count > 0)
                {
                    try
                    {
                        var starList = await _context.DanhGias
                            .Where(d => productIds.Contains(d.SanPhamId) && d.TrangThai == 1)
                            .Select(d => d.SoSao)
                            .ToListAsync();
                        totalReviews = starList.Count;
                        if (totalReviews > 0)
                        {
                            rating = Math.Round(starList.Average(), 1);
                        }
                    }
                    catch
                    {
                        // Giữ nguyên 0.0
                    }
                }

                // 4. LẤY MÃ GIẢM GIÁ ĐỘC QUYỀN THUỘC CHÍNH XÁC SHOP NÀY:
                // Tải entity thô trước từ database để tránh lỗi Linq translation hoặc SqlDateTime overflow
                var now = DateTime.Now;
                var rawVouchers = await _context.MaGiamGias
                    .Where(v => v.CuaHangId == targetShopId && v.TrangThai && v.NgayKetThuc >= now)
                    .OrderBy(v => v.DonHangToiThieu)
                    .ToListAsync();

                var shopVouchers = rawVouchers.Select(v => new
                {
                    v.MaGiamGiaId,
                    CuaHangId = targetShopId,
                    TenCuaHang = shopName,
                    v.MaCode,
                    v.MoTa,
                    v.LoaiGiamGia,
                    v.GiaTriGiam,
                    v.DonHangToiThieu,
                    v.GiamToiDa,
                    v.SoLuotSuDung,
                    v.SoLuotDaSuDung,
                    v.NgayBatDau,
                    v.NgayKetThuc,
                    v.TrangThai,
                    IsShopVoucher = true,
                    IsToanSan = false,
                    Note = $"Chỉ áp dụng cho các sản phẩm thuộc Shop {shopName}"
                }).ToList();

                // 5. HÌNH ẢNH SẢN PHẨM:
                var images = new Dictionary<int, string>();
                if (productIds.Count > 0)
                {
                    try
                    {
                        var rawImages = await _context.HinhAnhSanPhams
                            .Where(h => productIds.Contains(h.SanPhamId))
                            .ToListAsync();

                        images = rawImages
                            .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                            .ThenBy(h => h.ThuTuHienThi)
                            .GroupBy(h => h.SanPhamId)
                            .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);
                    }
                    catch
                    {
                        // Bỏ qua lỗi ảnh để không chặn tải trang
                    }
                }

                // Lấy thống kê đánh giá cho từng sản phẩm của shop
                var prodReviewStats = new Dictionary<int, (double DiemDanhGia, int TongDanhGia)>();
                if (productIds.Count > 0)
                {
                    try
                    {
                        var stats = await _context.DanhGias
                            .Where(d => productIds.Contains(d.SanPhamId) && d.TrangThai == 1)
                            .GroupBy(d => d.SanPhamId)
                            .Select(g => new
                            {
                                SanPhamId = g.Key,
                                DiemDanhGia = Math.Round(g.Average(x => (double)x.SoSao), 1),
                                TongDanhGia = g.Count()
                            })
                            .ToListAsync();
                        prodReviewStats = stats.ToDictionary(x => x.SanPhamId, x => (x.DiemDanhGia, x.TongDanhGia));
                    }
                    catch
                    {
                        // Bỏ qua lỗi thống kê đánh giá
                    }
                }

                var productDtos = products.Select(p => new
                {
                    p.SanPhamId,
                    CuaHangId = targetShopId,
                    p.DanhMucId,
                    TenDanhMuc = p.DanhMuc?.TenDanhMuc ?? "Manga",
                    p.TenSanPham,
                    p.TacGia,
                    p.NhaXuatBan,
                    p.Gia,
                    p.GiaKhuyenMai,
                    p.SoLuongTon,
                    SoLuongDaBan = p.SoLuongDaBan > 0 ? p.SoLuongDaBan : 0,
                    DiemDanhGia = prodReviewStats.ContainsKey(p.SanPhamId) ? prodReviewStats[p.SanPhamId].DiemDanhGia : 0.0,
                    TongDanhGia = prodReviewStats.ContainsKey(p.SanPhamId) ? prodReviewStats[p.SanPhamId].TongDanhGia : 0,
                    p.DoTuoi,
                    p.HinhThuc,
                    p.SoTap,
                    p.TrangThai,
                    p.TrangThaiHoatDong,
                    HinhAnhChinh = images.ContainsKey(p.SanPhamId) ? images[p.SanPhamId] : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80",
                    DuongDanAnh = images.ContainsKey(p.SanPhamId) ? images[p.SanPhamId] : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80",
                    p.NgayTao
                }).ToList();

                var result = new
                {
                    Shop = shopDto,
                    Vouchers = shopVouchers,
                    TotalProducts = productDtos.Count,
                    TotalSold = realSoldFromOrders,
                    Rating = rating,
                    TotalReviews = totalReviews,
                    ResponseRate = "100%",
                    ResponseTime = "Nhanh (< 15p)",
                    Products = productDtos
                };

                return Ok(ApiResponse<object>.Ok(result, "Lấy hồ sơ cửa hàng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. PUT: api/seller/shop (U067, U068: Cập nhật thông tin & Logo Shop từ JWT)
        // ==============================================================
        [HttpPut("shop")]
        public async Task<IActionResult> UpdateShop([FromBody] UpdateShopDto model)
        {
            try
            {
                await EnsureCuaHangColumnsAsync();

                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                if (!string.IsNullOrWhiteSpace(model.TenCuaHang)) shop!.TenCuaHang = model.TenCuaHang.Trim();
                if (!string.IsNullOrWhiteSpace(model.MoTa)) shop!.MoTa = model.MoTa.Trim();
                if (!string.IsNullOrWhiteSpace(model.Logo)) shop!.Logo = model.Logo.Trim();
                if (!string.IsNullOrWhiteSpace(model.SoDienThoai)) shop!.SoDienThoai = model.SoDienThoai.Trim();

                if (!string.IsNullOrWhiteSpace(model.TinhThanh)) shop!.TinhThanh = model.TinhThanh.Trim();
                if (!string.IsNullOrWhiteSpace(model.QuanHuyen)) shop!.QuanHuyen = model.QuanHuyen.Trim();
                if (!string.IsNullOrWhiteSpace(model.PhuongXa)) shop!.PhuongXa = model.PhuongXa.Trim();
                if (!string.IsNullOrWhiteSpace(model.DiaChiChiTiet)) shop!.DiaChiChiTiet = model.DiaChiChiTiet.Trim();

                if (!string.IsNullOrWhiteSpace(model.TinhThanh) || !string.IsNullOrWhiteSpace(model.DiaChiChiTiet))
                {
                    var fullAddr = string.Join(", ", new[] { shop!.DiaChiChiTiet, shop.PhuongXa, shop.QuanHuyen, shop.TinhThanh }.Where(s => !string.IsNullOrWhiteSpace(s)));
                    if (!string.IsNullOrWhiteSpace(fullAddr)) shop.DiaChi = fullAddr;
                }
                else if (!string.IsNullOrWhiteSpace(model.DiaChi))
                {
                    shop!.DiaChi = model.DiaChi.Trim();
                }

                shop!.TrangThai = true;
                shop.NgayCapNhat = DateTime.Now;

                // Đồng bộ chuyển tất cả sản phẩm người bán đã đăng sang đúng CuaHangId này
                var userProducts = await _context.SanPhams
                    .Where(s => s.CuaHangId != shop.CuaHangId && s.CuaHang != null && s.CuaHang.NguoiBanId == shop.NguoiBanId)
                    .ToListAsync();
                foreach (var p in userProducts)
                {
                    p.CuaHangId = shop.CuaHangId;
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(shop, "Cập nhật thông tin cửa hàng thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 4. GET: api/seller/dashboard (U093, U094, U095: Dashboard lấy ID từ JWT)
        // ==============================================================
        [HttpGet("dashboard")]
        public async Task<IActionResult> GetDashboard([FromQuery] int? shopId)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                int targetShopId = shop!.CuaHangId;
                if (IsCurrentUserAdmin() && shopId.HasValue && shopId.Value > 0)
                {
                    var explicitShop = await _context.CuaHangs.FindAsync(shopId.Value);
                    if (explicitShop != null)
                    {
                        targetShopId = explicitShop.CuaHangId;
                    }
                }

                var products = await _context.SanPhams
                    .Where(s => s.CuaHangId == targetShopId)
                    .ToListAsync();

                var orders = await _context.DonHangs
                    .Where(o => o.CuaHangId == targetShopId)
                    .ToListAsync();

                // Tổng doanh thu thực tế từ các đơn hoàn thành / đã giao (loại bỏ đơn hủy / đổi trả hoàn tiền)
                var totalRevenue = orders
                    .Where(o => (o.TrangThaiDonHang == "HoanThanh" || o.TrangThaiDonHang == "DaGiao") && o.TrangThaiDonHang != "DaDoiTra" && o.TrangThaiThanhToan != "HoanTien")
                    .Sum(o => o.TongTien);

                var newOrdersCount = orders.Count(o => o.TrangThaiDonHang == "ChoXacNhan");
                var totalOrders = orders.Count(o => o.TrangThaiDonHang != "DaHuy" && o.TrangThaiDonHang != "DaDoiTra");

                // Tồn kho thấp (<= 20 cuốn)
                var lowStockProducts = products
                    .Where(s => s.SoLuongTon <= 20)
                    .OrderBy(s => s.SoLuongTon)
                    .Take(5)
                    .Select(s => new
                    {
                        s.SanPhamId,
                        s.TenSanPham,
                        s.Gia,
                        s.SoLuongTon
                    })
                    .ToList();

                // Top truyện bán chạy nhất của Shop (U095)
                var bestSellers = products
                    .OrderByDescending(s => s.SoLuongDaBan)
                    .Take(5)
                    .Select(s => new
                    {
                        s.SanPhamId,
                        s.TenSanPham,
                        s.TacGia,
                        s.SoLuongDaBan,
                        s.SoLuongTon
                    })
                    .ToList();

                var dashboardData = new
                {
                    totalRevenue,
                    newOrdersCount,
                    totalOrders,
                    lowStockCount = products.Count(s => s.SoLuongTon <= 20),
                    bestSellers,
                    lowStockProducts
                };

                return Ok(ApiResponse<object>.Ok(dashboardData, "Lấy số liệu thống kê thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 5. GET: api/seller/products (U071: Danh sách truyện của Shop lấy ID từ JWT)
        // ==============================================================
        [HttpGet("products")]
        public async Task<IActionResult> GetShopProducts([FromQuery] int? shopId)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                int targetShopId = shop!.CuaHangId;
                if (IsCurrentUserAdmin() && shopId.HasValue && shopId.Value > 0)
                {
                    var explicitShop = await _context.CuaHangs.FindAsync(shopId.Value);
                    if (explicitShop != null)
                    {
                        targetShopId = explicitShop.CuaHangId;
                    }
                }

                var products = await _context.SanPhams
                    .Include(s => s.DanhMuc)
                    .Where(s => s.CuaHangId == targetShopId)
                    .OrderByDescending(s => s.NgayTao)
                    .ToListAsync();

                var spIds = products.Select(p => p.SanPhamId).ToList();

                var rawImages = await _context.HinhAnhSanPhams
                    .Where(h => spIds.Contains(h.SanPhamId))
                    .ToListAsync();

                var rawVariants = await _context.BienTheSanPhams
                    .Where(b => spIds.Contains(b.SanPhamId))
                    .OrderBy(b => b.BienTheId)
                    .ToListAsync();

                var variantsByProduct = rawVariants
                    .GroupBy(b => b.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.Select(b => (object)new
                    {
                        b.BienTheId,
                        b.SanPhamId,
                        TenBienThe = $"{b.GiaTri1}{(string.IsNullOrWhiteSpace(b.GiaTri2) ? "" : " - " + b.GiaTri2)}",
                        ThuocTinh1 = b.TenNhom1,
                        b.GiaTri1,
                        ThuocTinh2 = b.TenNhom2,
                        b.GiaTri2,
                        b.Gia,
                        b.GiaKhuyenMai,
                        b.SoLuongTon,
                        b.SoLuongDaBan,
                        SKU = b.SKU,
                        b.ISBN,
                        b.HinhAnh,
                        b.KhoiLuong,
                        b.GhiChuTinhTrang,
                        b.TrangThai
                    }).ToList());

                var allImagesByProduct = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.Select(h => h.DuongDanAnh).ToList());

                var mainImages = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

                var result = products.Select(p => new
                {
                    p.SanPhamId,
                    p.CuaHangId,
                    p.DanhMucId,
                    TenDanhMuc = p.DanhMuc?.TenDanhMuc ?? "Manga",
                    p.TenSanPham,
                    p.TacGia,
                    p.NhaXuatBan,
                    p.ISBN,
                    p.SoTap,
                    p.MoTa,
                    p.Gia,
                    p.GiaKhuyenMai,
                    p.SoLuongTon,
                    p.SoLuongDaBan,
                    p.DoTuoi,
                    p.TinhTrang,
                    p.GhiChuTinhTrang,
                    p.PhienBan,
                    p.NguongCanhBao,
                    p.LyDoTuChoi,
                    p.KhoiLuong,
                    p.KichThuoc,
                    p.ChieuDai,
                    p.ChieuRong,
                    p.ChieuCao,
                    p.HinhThuc,
                    p.NgonNgu,
                    p.SoTrang,
                    p.NamXuatBan,
                    p.BoTruyenId,
                    p.TrangThai, // Pending, Approved, Rejected, Draft, An
                    p.TrangThaiHoatDong, // 1: Đang bán, 0: Ngừng bán
                    p.NgayTao,
                    HinhAnhChinh = mainImages.ContainsKey(p.SanPhamId)
                        ? mainImages[p.SanPhamId]
                        : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80",
                    DuongDanAnh = mainImages.ContainsKey(p.SanPhamId)
                        ? mainImages[p.SanPhamId]
                        : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80",
                    HinhAnhs = allImagesByProduct.ContainsKey(p.SanPhamId) ? allImagesByProduct[p.SanPhamId] : new List<string>(),
                    BienTheSanPhams = variantsByProduct.ContainsKey(p.SanPhamId) ? variantsByProduct[p.SanPhamId] : new List<object>(),
                    BienThes = variantsByProduct.ContainsKey(p.SanPhamId) ? variantsByProduct[p.SanPhamId] : new List<object>()
                }).ToList();

                return Ok(ApiResponse<object>.Ok(result, "Lấy danh sách truyện của shop thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 5b. GET: api/seller/products/{id:int} (Lấy chi tiết truyện để chỉnh sửa phía Seller - Bảo vệ phân quyền theo Shop)
        // ==============================================================
        [HttpGet("products/{id:int}")]
        public async Task<IActionResult> GetProductDetailForSeller(int id)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var product = await _context.SanPhams
                    .Include(s => s.DanhMuc)
                    .Include(s => s.BoTruyen)
                    .Include(s => s.BienTheSanPhams)
                    .Include(s => s.HinhAnhSanPhams)
                    .FirstOrDefaultAsync(s => s.SanPhamId == id);

                if (product == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy tác phẩm này"));
                }

                if (product.CuaHangId != shop!.CuaHangId)
                {
                    return StatusCode(403, ApiResponse<object>.Fail("Bạn không có quyền truy cập hoặc chỉnh sửa tác phẩm của gian hàng khác."));
                }

                var mainImg = product.HinhAnhSanPhams
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .Select(h => h.DuongDanAnh)
                    .FirstOrDefault() ?? "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500";

                var images = product.HinhAnhSanPhams
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .Select(h => h.DuongDanAnh)
                    .ToList();

                var hasOrders = await _context.ChiTietDonHangs.AnyAsync(c => c.SanPhamId == id);
                var orderedVariantIds = await _context.ChiTietDonHangs
                    .Where(c => c.SanPhamId == id && c.BienTheId.HasValue)
                    .Select(c => c.BienTheId!.Value)
                    .Distinct()
                    .ToListAsync();

                var variants = product.BienTheSanPhams
                    .OrderBy(b => b.BienTheId)
                    .Select(b => new
                    {
                        b.BienTheId,
                        b.SanPhamId,
                        TenBienThe = $"{b.GiaTri1}{(string.IsNullOrWhiteSpace(b.GiaTri2) ? "" : " - " + b.GiaTri2)}",
                        ThuocTinh1 = b.TenNhom1,
                        b.GiaTri1,
                        ThuocTinh2 = b.TenNhom2,
                        b.GiaTri2,
                        b.Gia,
                        b.GiaKhuyenMai,
                        b.SoLuongTon,
                        b.SoLuongDaBan,
                        SKU = b.SKU,
                        b.ISBN,
                        b.HinhAnh,
                        b.KhoiLuong,
                        b.GhiChuTinhTrang,
                        b.TrangThai,
                        HasOrders = orderedVariantIds.Contains(b.BienTheId)
                    })
                    .ToList();

                var result = new
                {
                    product.SanPhamId,
                    product.CuaHangId,
                    product.DanhMucId,
                    TenDanhMuc = product.DanhMuc?.TenDanhMuc ?? "Truyện Tranh",
                    product.BoTruyenId,
                    TenBoTruyen = product.BoTruyen?.TenBo,
                    product.TenSanPham,
                    product.TacGia,
                    product.NhaXuatBan,
                    product.ISBN,
                    product.SoTap,
                    product.MoTa,
                    product.Gia,
                    product.GiaKhuyenMai,
                    product.SoLuongTon,
                    product.SoLuongDaBan,
                    product.DoTuoi,
                    product.NgonNgu,
                    product.HinhThuc,
                    product.TinhTrang,
                    product.GhiChuTinhTrang,
                    product.PhienBan,
                    product.KhoiLuong,
                    product.KichThuoc,
                    product.ChieuDai,
                    product.ChieuRong,
                    product.ChieuCao,
                    product.SoTrang,
                    product.NamXuatBan,
                    product.NguongCanhBao,
                    product.TrangThai,
                    product.TrangThaiHoatDong,
                    product.LyDoTuChoi,
                    product.NgayTao,
                    product.NgayCapNhat,
                    HasOrders = hasOrders,
                    HinhAnhChinh = mainImg,
                    DuongDanAnh = mainImg,
                    HinhAnhs = images,
                    BienTheSanPhams = variants,
                    BienThes = variants
                };

                return Ok(ApiResponse<object>.Ok(result, "Lấy thông tin chi tiết tác phẩm thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 6. POST: api/seller/products (U072, U075: Đăng truyện mới gán CuaHangId từ JWT)
        // ==============================================================
        [HttpPost("products")]
        [RequestSizeLimit(104857600)] // 100MB
        public async Task<IActionResult> AddProduct([FromBody] SellerAddProductDto model)
        {
            try
            {
                await EnsureSanPhamColumnsAsync();

                if (string.IsNullOrWhiteSpace(model.TenSanPham))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập tên truyện"));
                }

                // VALIDATION: Giá sản phẩm và Số lượng tồn kho
                if (model.BienThes != null && model.BienThes.Count > 0)
                {
                    foreach (var bt in model.BienThes)
                    {
                        if (bt.Gia < 1000)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Giá sản phẩm phải lớn hơn 1.000 VNĐ"));
                        }
                        if (bt.SoLuongTon < 0)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Số lượng tồn kho phải là số nguyên không âm"));
                        }
                        if (bt.GiaKhuyenMai.HasValue && bt.GiaKhuyenMai.Value > 0)
                        {
                            if (bt.GiaKhuyenMai.Value >= bt.Gia)
                            {
                                return BadRequest(ApiResponse<object>.Fail($"Giá khuyến mãi của biến thể ({bt.GiaKhuyenMai.Value:N0}đ) phải nhỏ hơn giá gốc ({bt.Gia:N0}đ)."));
                            }
                            if (bt.GiaKhuyenMai.Value < 1000)
                            {
                                return BadRequest(ApiResponse<object>.Fail($"Giá khuyến mãi của biến thể ({bt.GiaKhuyenMai.Value:N0}đ) không được nhỏ hơn 1.000 VNĐ."));
                            }
                            var varPct = Math.Round(((bt.Gia - bt.GiaKhuyenMai.Value) / bt.Gia) * 100m, 2);
                            if (varPct > 90m)
                            {
                                return BadRequest(ApiResponse<object>.Fail($"Mức giảm giá của biến thể không được vượt quá 90% (hiện giảm {varPct:N1}%)."));
                            }
                        }
                    }
                }
                else
                {
                    if (model.Gia < 1000)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Giá sản phẩm phải lớn hơn 1.000 VNĐ"));
                    }
                    if (model.SoLuongTon < 0)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Số lượng tồn kho phải là số nguyên không âm"));
                    }
                    if (model.GiaKhuyenMai.HasValue && model.GiaKhuyenMai.Value > 0)
                    {
                        if (model.GiaKhuyenMai.Value >= model.Gia)
                        {
                            return BadRequest(ApiResponse<object>.Fail($"Giá khuyến mãi ({model.GiaKhuyenMai.Value:N0}đ) phải nhỏ hơn giá gốc ({model.Gia:N0}đ)."));
                        }
                        if (model.GiaKhuyenMai.Value < 1000)
                        {
                            return BadRequest(ApiResponse<object>.Fail($"Giá khuyến mãi ({model.GiaKhuyenMai.Value:N0}đ) không được nhỏ hơn 1.000 VNĐ."));
                        }
                        var pct = Math.Round(((model.Gia - model.GiaKhuyenMai.Value) / model.Gia) * 100m, 2);
                        if (pct > 90m)
                        {
                            return BadRequest(ApiResponse<object>.Fail($"Mức giảm giá không được vượt quá 90% giá gốc theo quy định thương mại điện tử (hiện giảm {pct:N1}%)."));
                        }
                    }
                }

                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                int targetShopId = shop!.CuaHangId;

                // Xử lý DanhMucId an toàn (tránh lỗi Foreign Key nếu DanhMucId không có trong DB)
                int targetDanhMucId = model.DanhMucId;
                if (targetDanhMucId <= 0 || !await _context.DanhMucs.AnyAsync(d => d.DanhMucId == targetDanhMucId))
                {
                    var fallbackCat = await _context.DanhMucs.OrderBy(d => d.DanhMucId).FirstOrDefaultAsync();
                    if (fallbackCat != null)
                    {
                        targetDanhMucId = fallbackCat.DanhMucId;
                    }
                    else
                    {
                        var newCat = new DanhMuc
                        {
                            TenDanhMuc = "Manga",
                            MoTa = "Truyện tranh Nhật Bản",
                            TrangThai = true,
                            NgayTao = DateTime.Now
                        };
                        _context.DanhMucs.Add(newCat);
                        await _context.SaveChangesAsync();
                        targetDanhMucId = newCat.DanhMucId;
                    }
                }

                // Xử lý tạo Bộ Truyện (Series) nếu người bán nhập tên bộ mới (kèm Deduplication)
                int? boTruyenId = model.BoTruyenId;
                string? seriesTitle = null;

                if ((!boTruyenId.HasValue || boTruyenId <= 0) && !string.IsNullOrWhiteSpace(model.TenBoMoi))
                {
                    var cleanBoMoi = SeriesController.NormalizeSeriesTitle(model.TenBoMoi);
                    var unaccentedBoMoi = SeriesController.RemoveDiacritics(cleanBoMoi.ToLower());

                    var allBo = await _context.BoTruyens.ToListAsync();
                    var existingBo = allBo.FirstOrDefault(b =>
                        b.TenBo.Trim().Equals(cleanBoMoi, StringComparison.OrdinalIgnoreCase) ||
                        SeriesController.RemoveDiacritics(b.TenBo.Trim().ToLower()) == unaccentedBoMoi
                    );

                    if (existingBo == null)
                    {
                        var boTacGia = !string.IsNullOrWhiteSpace(model.TacGia) ? SeriesController.NormalizeSeriesTitle(model.TacGia) : null;
                        var boNxb = !string.IsNullOrWhiteSpace(model.NhaXuatBan) ? model.NhaXuatBan.Trim() : "NXB Kim Đồng";

                        existingBo = new BoTruyen
                        {
                            TenBo = cleanBoMoi,
                            TacGiaMacDinh = boTacGia,
                            NhaXuatBanMacDinh = boNxb,
                            TongSoTap = model.TongSoTap,
                            TrangThaiPhatHanh = "Đang phát hành",
                            NgayTao = DateTime.Now
                        };
                        _context.BoTruyens.Add(existingBo);
                        await _context.SaveChangesAsync();
                    }
                    boTruyenId = existingBo.BoTruyenId;
                    seriesTitle = existingBo.TenBo;
                }
                else if (boTruyenId.HasValue && boTruyenId.Value > 0)
                {
                    var existingBo = await _context.BoTruyens.FindAsync(boTruyenId.Value);
                    if (existingBo != null)
                    {
                        seriesTitle = existingBo.TenBo;
                    }
                    else
                    {
                        boTruyenId = null;
                    }
                }
                else
                {
                    boTruyenId = null;
                }

                // QUY TẮC CHUẨN HÓA TÊN TỰA TRUYỆN ĐỒNG NHẤT (DATA NORMALIZATION)
                string tenSp;
                if (!string.IsNullOrWhiteSpace(seriesTitle))
                {
                    // Nếu thuộc bộ truyện (không phải One-shot), tự động ghép chuẩn: {TenBo} - Tập {SoTap}
                    if (model.SoTap.HasValue && model.SoTap.Value > 0)
                    {
                        var canonical = $"{seriesTitle} - Tập {model.SoTap.Value}";
                        if (!string.IsNullOrWhiteSpace(model.PhienBan)
                            && model.PhienBan != "Bản thường"
                            && !model.PhienBan.Contains("Kho")
                            && !canonical.Contains(model.PhienBan))
                        {
                            canonical += $" ({model.PhienBan})";
                        }
                        tenSp = canonical;
                    }
                    else
                    {
                        tenSp = seriesTitle;
                    }
                }
                else
                {
                    tenSp = SeriesController.NormalizeSeriesTitle(model.TenSanPham);
                }

                // QUY ĐỊNH MỚI: Người bán đăng sản phẩm là đăng luôn lên sàn, không qua Admin duyệt
                bool isShopValid = shop == null || shop.TrangThai;

                string initialStatus;
                bool initialActive;

                var rawStatus = !string.IsNullOrWhiteSpace(model.TrangThai) ? model.TrangThai.Trim() : "DangBan";
                if (rawStatus == "Draft")
                {
                    initialStatus = "Draft";
                    initialActive = false;
                }
                else if (rawStatus == "An")
                {
                    initialStatus = "An";
                    initialActive = false;
                }
                else
                {
                    // Tự động mở bán trực tiếp lên sàn ngay lập tức không cần duyệt
                    initialStatus = "DangBan";
                    initialActive = isShopValid;
                }

                // Giới hạn độ dài chuỗi ký tự theo đúng schema SQL Server
                if (tenSp.Length > 250) tenSp = tenSp.Substring(0, 250);

                var tacGia = !string.IsNullOrWhiteSpace(model.TacGia) ? model.TacGia.Trim() : "Đang cập nhật";
                if (tacGia.Length > 150) tacGia = tacGia.Substring(0, 150);

                var nxb = !string.IsNullOrWhiteSpace(model.NhaXuatBan) ? model.NhaXuatBan.Trim() : "NXB Kim Đồng";
                if (nxb.Length > 150) nxb = nxb.Substring(0, 150);

                var isbn = model.ISBN?.Trim();
                if (isbn != null && isbn.Length > 30) isbn = isbn.Substring(0, 30);

                var tinhTrang = !string.IsNullOrWhiteSpace(model.TinhTrang) ? model.TinhTrang.Trim() : "Mới 100% nguyên seal";
                if (tinhTrang.Length > 200) tinhTrang = tinhTrang.Substring(0, 200);

                var ghiChuTinhTrang = !string.IsNullOrWhiteSpace(model.GhiChuTinhTrang) ? model.GhiChuTinhTrang.Trim() : null;
                if (ghiChuTinhTrang != null && ghiChuTinhTrang.Length > 500) ghiChuTinhTrang = ghiChuTinhTrang.Substring(0, 500);

                var phienBan = !string.IsNullOrWhiteSpace(model.PhienBan) ? model.PhienBan.Trim() : "Bản thường";
                if (phienBan.Length > 500) phienBan = phienBan.Substring(0, 500);

                var doTuoi = model.DoTuoi?.Trim() ?? "13+";
                if (doTuoi.Length > 50) doTuoi = doTuoi.Substring(0, 50);

                var ngonNgu = model.NgonNgu?.Trim() ?? "Tiếng Việt";
                if (ngonNgu.Length > 50) ngonNgu = ngonNgu.Substring(0, 50);

                var hinhThuc = model.HinhThuc?.Trim() ?? "Bìa mềm";
                if (hinhThuc.Length > 50) hinhThuc = hinhThuc.Substring(0, 50);

                var kichThuoc = model.KichThuoc?.Trim();
                if (kichThuoc != null && kichThuoc.Length > 50) kichThuoc = kichThuoc.Substring(0, 50);

                decimal initialGia = model.Gia;
                int initialStock = model.SoLuongTon;

                // Nếu có danh sách biến thể (Phân loại hàng Shopee 2 tầng)
                if (model.BienThes != null && model.BienThes.Count > 0)
                {
                    var activeVars = model.BienThes.Where(b => b.TrangThai != false).ToList();
                    if (activeVars.Count > 0)
                    {
                        initialGia = activeVars.Min(b => b.Gia);
                        initialStock = activeVars.Sum(b => b.SoLuongTon);
                    }
                }

                var product = new SanPham
                {
                    CuaHangId = targetShopId,
                    DanhMucId = targetDanhMucId,
                    TenSanPham = tenSp,
                    TacGia = tacGia,
                    NhaXuatBan = nxb,
                    ISBN = isbn,
                    SoTap = model.SoTap,
                    MoTa = model.MoTa?.Trim(),
                    Gia = initialGia,
                    GiaKhuyenMai = model.GiaKhuyenMai,
                    SoLuongTon = initialStock,
                    SoLuongDaBan = 0,
                    DoTuoi = doTuoi,
                    TinhTrang = tinhTrang,
                    GhiChuTinhTrang = ghiChuTinhTrang,
                    PhienBan = phienBan,
                    TenNhomPhanLoai1 = !string.IsNullOrWhiteSpace(model.TenNhomPhanLoai1) ? model.TenNhomPhanLoai1.Trim() : null,
                    TenNhomPhanLoai2 = !string.IsNullOrWhiteSpace(model.TenNhomPhanLoai2) ? model.TenNhomPhanLoai2.Trim() : null,
                    NguongCanhBao = model.NguongCanhBao.HasValue && model.NguongCanhBao.Value >= 0 ? model.NguongCanhBao.Value : 10,
                    NgonNgu = ngonNgu,
                    HinhThuc = hinhThuc,
                    SoTrang = model.SoTrang,
                    NamXuatBan = model.NamXuatBan,
                    KhoiLuong = model.KhoiLuong,
                    KichThuoc = kichThuoc,
                    ChieuDai = model.ChieuDai,
                    ChieuRong = model.ChieuRong,
                    ChieuCao = model.ChieuCao,
                    BoTruyenId = boTruyenId,
                    NguoiTaoId = shop!.NguoiBanId,
                    TrangThai = initialStatus,
                    TrangThaiHoatDong = model.TrangThaiHoatDong ?? initialActive,
                    NgayTao = DateTime.Now
                };

                _context.SanPhams.Add(product);
                await _context.SaveChangesAsync();

                // Lưu hình ảnh bìa chính (tự động chuyển Base64 thành file nếu có)
                var mainImgUrl = await ProcessImageUrlAsync(model.DuongDanAnh);

                var img = new HinhAnhSanPham
                {
                    SanPhamId = product.SanPhamId,
                    DuongDanAnh = mainImgUrl,
                    LaAnhChinh = true,
                    ThuTuHienThi = 1,
                    NgayTao = DateTime.Now
                };
                _context.HinhAnhSanPhams.Add(img);

                // Lưu các hình ảnh phụ (gallery: trang đọc thử, bìa sau, quà tặng)
                if (model.HinhAnhPhu != null && model.HinhAnhPhu.Count > 0)
                {
                    int order = 2;
                    foreach (var subImg in model.HinhAnhPhu)
                    {
                        var processedSub = await ProcessImageUrlAsync(subImg);
                        if (!string.IsNullOrWhiteSpace(processedSub) && processedSub != mainImgUrl)
                        {
                            _context.HinhAnhSanPhams.Add(new HinhAnhSanPham
                            {
                                SanPhamId = product.SanPhamId,
                                DuongDanAnh = processedSub,
                                LaAnhChinh = false,
                                ThuTuHienThi = order++,
                                NgayTao = DateTime.Now
                            });
                        }
                    }
                }

                // Lưu danh sách phân loại biến thể nếu có (Shopee 2 tầng)
                if (model.BienThes != null && model.BienThes.Count > 0)
                {
                    foreach (var bt in model.BienThes)
                    {
                        if (string.IsNullOrWhiteSpace(bt.GiaTri1)) continue;

                        string? btImg = null;
                        if (!string.IsNullOrWhiteSpace(bt.HinhAnh))
                        {
                            btImg = await ProcessImageUrlAsync(bt.HinhAnh);
                        }

                        var bienThe = new BienTheSanPham
                        {
                            SanPhamId = product.SanPhamId,
                            TenNhom1 = !string.IsNullOrWhiteSpace(bt.TenNhom1) ? bt.TenNhom1.Trim() : product.TenNhomPhanLoai1,
                            GiaTri1 = bt.GiaTri1.Trim(),
                            TenNhom2 = !string.IsNullOrWhiteSpace(bt.TenNhom2) ? bt.TenNhom2.Trim() : product.TenNhomPhanLoai2,
                            GiaTri2 = !string.IsNullOrWhiteSpace(bt.GiaTri2) ? bt.GiaTri2.Trim() : null,
                            SKU = bt.SKU?.Trim(),
                            ISBN = bt.ISBN?.Trim(),
                            Gia = bt.Gia,
                            GiaKhuyenMai = bt.GiaKhuyenMai,
                            SoLuongTon = bt.SoLuongTon,
                            SoLuongDaBan = 0,
                            HinhAnh = btImg,
                            KhoiLuong = bt.KhoiLuong ?? product.KhoiLuong,
                            GhiChuTinhTrang = bt.GhiChuTinhTrang?.Trim(),
                            TrangThai = bt.TrangThai ?? true,
                            NgayTao = DateTime.Now
                        };
                        _context.BienTheSanPhams.Add(bienThe);
                    }
                }

                await _context.SaveChangesAsync();

                // Gửi thông báo đến bạn đọc theo dõi bộ truyện nếu truyện ở trạng thái mở bán
                if (product.BoTruyenId.HasValue && product.BoTruyenId.Value > 0 && (product.TrangThai == "Approved" || product.TrangThai == "DaDuyet" || product.TrangThai == "Active" || product.TrangThai == "DangBan"))
                {
                    await SeriesController.NotifyFollowersNewVolumeAsync(_context, product.BoTruyenId.Value, product.SanPhamId, product.TenSanPham, seriesTitle);
                }

                return Ok(ApiResponse<object>.Ok(product, "Đăng sản phẩm lên sàn thành công! Tác phẩm của bạn đã bắt đầu mở bán."));
            }
            catch (Exception ex)
            {
                var sb = new System.Text.StringBuilder();
                for (var curr = ex; curr != null; curr = curr.InnerException)
                {
                    if (!string.IsNullOrWhiteSpace(curr.Message))
                    {
                        if (sb.Length > 0) sb.Append(" --> ");
                        sb.Append(curr.Message);
                    }
                }
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {sb}"));
            }
        }

        // ==============================================================
        // 7. PUT: api/seller/products/{id} (U073, U076, U077, U078: Cập nhật truyện)
        // ==============================================================
        [HttpPut("products/{id}")]
        [RequestSizeLimit(104857600)] // 100MB
        public async Task<IActionResult> UpdateProduct(int id, [FromBody] SellerUpdateProductDto model)
        {
            try
            {
                await EnsureSanPhamColumnsAsync();

                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var product = await _context.SanPhams.FindAsync(id);
                if (product == null || product.CuaHangId != shop!.CuaHangId)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy tác phẩm này trong gian hàng của bạn"));
                }

                // VALIDATION: Giá sản phẩm, Số lượng tồn kho và Giá khuyến mãi khi cập nhật
                if (model.Gia.HasValue && model.Gia.Value < 1000)
                {
                    return BadRequest(ApiResponse<object>.Fail("Giá sản phẩm phải lớn hơn 1.000 VNĐ"));
                }
                if (model.SoLuongTon.HasValue && model.SoLuongTon.Value < 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Số lượng tồn kho phải là số nguyên không âm"));
                }
                if (model.GiaKhuyenMai.HasValue && model.GiaKhuyenMai.Value > 0)
                {
                    var basePrice = model.Gia ?? product.Gia;
                    if (model.GiaKhuyenMai.Value >= basePrice)
                    {
                        return BadRequest(ApiResponse<object>.Fail($"Giá khuyến mãi ({model.GiaKhuyenMai.Value:N0}đ) phải nhỏ hơn giá bán ({basePrice:N0}đ)."));
                    }
                    if (model.GiaKhuyenMai.Value < 1000)
                    {
                        return BadRequest(ApiResponse<object>.Fail($"Giá khuyến mãi ({model.GiaKhuyenMai.Value:N0}đ) không được nhỏ hơn 1.000 VNĐ."));
                    }
                    var pct = Math.Round(((basePrice - model.GiaKhuyenMai.Value) / basePrice) * 100m, 2);
                    if (pct > 90m)
                    {
                        return BadRequest(ApiResponse<object>.Fail($"Mức giảm giá không được vượt quá 90% giá gốc theo quy định thương mại điện tử (hiện giảm {pct:N1}%)."));
                    }
                }
                if (model.BienThes != null && model.BienThes.Count > 0)
                {
                    foreach (var bt in model.BienThes)
                    {
                        if (bt.Gia < 1000)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Giá sản phẩm phải lớn hơn 1.000 VNĐ"));
                        }
                        if (bt.SoLuongTon < 0)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Số lượng tồn kho phải là số nguyên không âm"));
                        }
                        if (bt.GiaKhuyenMai.HasValue && bt.GiaKhuyenMai.Value > 0)
                        {
                            if (bt.GiaKhuyenMai.Value >= bt.Gia)
                            {
                                return BadRequest(ApiResponse<object>.Fail($"Giá khuyến mãi của biến thể ({bt.GiaKhuyenMai.Value:N0}đ) phải nhỏ hơn giá gốc ({bt.Gia:N0}đ)."));
                            }
                            if (bt.GiaKhuyenMai.Value < 1000)
                            {
                                return BadRequest(ApiResponse<object>.Fail($"Giá khuyến mãi của biến thể ({bt.GiaKhuyenMai.Value:N0}đ) không được nhỏ hơn 1.000 VNĐ."));
                            }
                            var varPct = Math.Round(((bt.Gia - bt.GiaKhuyenMai.Value) / bt.Gia) * 100m, 2);
                            if (varPct > 90m)
                            {
                                return BadRequest(ApiResponse<object>.Fail($"Mức giảm giá của biến thể không được vượt quá 90% (hiện giảm {varPct:N1}%)."));
                            }
                        }
                    }
                }

                // VALIDATION: Kích thước & Khối lượng (phải là số dương > 0 khi truyền)
                if (model.KhoiLuong.HasValue && model.KhoiLuong.Value <= 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Khối lượng đóng gói phải lớn hơn 0 gram."));
                }
                if (model.ChieuDai.HasValue && model.ChieuDai.Value <= 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Chiều dài đóng gói phải lớn hơn 0 cm."));
                }
                if (model.ChieuRong.HasValue && model.ChieuRong.Value <= 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Chiều rộng đóng gói phải lớn hơn 0 cm."));
                }
                if (model.ChieuCao.HasValue && model.ChieuCao.Value <= 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Chiều cao đóng gói phải lớn hơn 0 cm."));
                }

                // KIỂM TRA LỊCH SỬ ĐƠN HÀNG & TRẠNG THÁI NIÊM YẾT ĐỂ BẢO VỆ TÍNH TOÀN VẸN
                var hasOrders = await _context.ChiTietDonHangs.AnyAsync(c => c.SanPhamId == id);
                bool isAlreadyPublished = product.TrangThai == "DangBan" || product.TrangThai == "Approved" || product.TrangThai == "DaDuyet" || hasOrders || product.SoLuongDaBan > 0;

                // 1. Tên tựa tác phẩm: nếu đã có đơn hàng thì không cho đổi hẳn sang tác phẩm khác
                if (!string.IsNullOrWhiteSpace(model.TenSanPham))
                {
                    var ten = model.TenSanPham.Trim();
                    if (hasOrders && !string.Equals(ten, product.TenSanPham.Trim(), StringComparison.OrdinalIgnoreCase))
                    {
                        return BadRequest(ApiResponse<object>.Fail("Tác phẩm này đã phát sinh đơn hàng, không thể thay đổi tên tựa truyện để bảo toàn tính minh bạch lịch sử đơn hàng và đối soát."));
                    }
                    product.TenSanPham = ten.Length > 250 ? ten.Substring(0, 250) : ten;
                }

                // 2. Hình thức phát hành cốt lõi: không cho đổi từ 1 tập/cuốn lẻ sang Boxset/Trọn bộ khi đã có đơn
                if (!string.IsNullOrWhiteSpace(model.HinhThuc))
                {
                    var ht = model.HinhThuc.Trim();
                    if (hasOrders && !string.IsNullOrEmpty(product.HinhThuc) && !string.Equals(ht, product.HinhThuc.Trim(), StringComparison.OrdinalIgnoreCase))
                    {
                        return BadRequest(ApiResponse<object>.Fail("Tác phẩm này đã phát sinh đơn hàng, không thể thay đổi hình thức phát hành cốt lõi (từ tập lẻ sang Trọn bộ/Boxset hoặc ngược lại)."));
                    }
                    product.HinhThuc = ht.Length > 50 ? ht.Substring(0, 50) : ht;
                }

                // 3. Thể loại danh mục: không đổi khi đã có đơn
                if (model.DanhMucId.HasValue && model.DanhMucId.Value > 0)
                {
                    if (hasOrders && model.DanhMucId.Value != product.DanhMucId)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Tác phẩm này đã phát sinh đơn hàng, không thể thay đổi thể loại danh mục niêm yết ban đầu."));
                    }
                    var catExists = await _context.DanhMucs.AnyAsync(d => d.DanhMucId == model.DanhMucId.Value);
                    if (catExists) product.DanhMucId = model.DanhMucId.Value;
                }

                // Cập nhật thông tin tác giả, NXB, mô tả, giá & tồn kho (cho phép sửa tự do)
                if (!string.IsNullOrWhiteSpace(model.TacGia))
                {
                    var tg = model.TacGia.Trim();
                    product.TacGia = tg.Length > 150 ? tg.Substring(0, 150) : tg;
                }
                if (!string.IsNullOrWhiteSpace(model.NhaXuatBan))
                {
                    var nxb = model.NhaXuatBan.Trim();
                    product.NhaXuatBan = nxb.Length > 150 ? nxb.Substring(0, 150) : nxb;
                }
                if (!string.IsNullOrWhiteSpace(model.ISBN))
                {
                    var isbn = model.ISBN.Trim();
                    product.ISBN = isbn.Length > 30 ? isbn.Substring(0, 30) : isbn;
                }
                if (model.SoTap.HasValue) product.SoTap = model.SoTap.Value;
                if (model.MoTa != null) product.MoTa = model.MoTa.Trim();
                if (model.Gia.HasValue && model.Gia.Value > 0) product.Gia = model.Gia.Value;
                if (model.GiaKhuyenMai.HasValue) product.GiaKhuyenMai = model.GiaKhuyenMai.Value;
                if (model.SoLuongTon.HasValue) product.SoLuongTon = model.SoLuongTon.Value;
                if (!string.IsNullOrWhiteSpace(model.DoTuoi))
                {
                    var dt = model.DoTuoi.Trim();
                    product.DoTuoi = dt.Length > 50 ? dt.Substring(0, 50) : dt;
                }
                if (model.TrangThaiHoatDong.HasValue) product.TrangThaiHoatDong = model.TrangThaiHoatDong.Value;
                if (!string.IsNullOrWhiteSpace(model.NgonNgu))
                {
                    var nn = model.NgonNgu.Trim();
                    product.NgonNgu = nn.Length > 50 ? nn.Substring(0, 50) : nn;
                }
                if (!string.IsNullOrWhiteSpace(model.TinhTrang))
                {
                    var tt = model.TinhTrang.Trim();
                    product.TinhTrang = tt.Length > 200 ? tt.Substring(0, 200) : tt;
                }
                if (model.GhiChuTinhTrang != null)
                {
                    var gc = model.GhiChuTinhTrang.Trim();
                    product.GhiChuTinhTrang = gc.Length > 500 ? gc.Substring(0, 500) : (string.IsNullOrWhiteSpace(gc) ? null : gc);
                }
                if (!string.IsNullOrWhiteSpace(model.PhienBan))
                {
                    var pb = model.PhienBan.Trim();
                    product.PhienBan = pb.Length > 500 ? pb.Substring(0, 500) : pb;
                }
                if (model.NguongCanhBao.HasValue) product.NguongCanhBao = model.NguongCanhBao.Value;
                if (model.SoTrang.HasValue) product.SoTrang = model.SoTrang.Value;
                if (model.NamXuatBan.HasValue) product.NamXuatBan = model.NamXuatBan.Value;
                if (model.KhoiLuong.HasValue) product.KhoiLuong = model.KhoiLuong.Value;
                if (!string.IsNullOrWhiteSpace(model.KichThuoc))
                {
                    var kt = model.KichThuoc.Trim();
                    product.KichThuoc = kt.Length > 50 ? kt.Substring(0, 50) : kt;
                }
                if (model.ChieuDai.HasValue) product.ChieuDai = model.ChieuDai.Value;
                if (model.ChieuRong.HasValue) product.ChieuRong = model.ChieuRong.Value;
                if (model.ChieuCao.HasValue) product.ChieuCao = model.ChieuCao.Value;
                if (model.BoTruyenId.HasValue)
                {
                    if (model.BoTruyenId.Value > 0)
                    {
                        var boExists = await _context.BoTruyens.AnyAsync(b => b.BoTruyenId == model.BoTruyenId.Value);
                        product.BoTruyenId = boExists ? model.BoTruyenId.Value : null;
                    }
                    else
                    {
                        product.BoTruyenId = null;
                    }
                }
                
                // Cập nhật trạng thái duyệt và an toàn dữ liệu: Mở bán trực tiếp, không qua Admin duyệt
                bool isShopValid = shop == null || shop.TrangThai;

                if (model.TrangThai == "Draft")
                {
                    product.TrangThai = "Draft";
                    product.TrangThaiHoatDong = false;
                }
                else if (model.TrangThai == "An")
                {
                    product.TrangThai = "An";
                    product.TrangThaiHoatDong = false;
                }
                else
                {
                    // Mở bán trực tiếp lên sàn ngay lập tức
                    product.TrangThai = "DangBan";
                    product.TrangThaiHoatDong = isShopValid;
                    product.LyDoTuChoi = null;
                }

                product.NgayCapNhat = DateTime.Now;

                // Cập nhật ảnh nếu có truyền ảnh mới
                if (!string.IsNullOrWhiteSpace(model.DuongDanAnh))
                {
                    var mainImg = await _context.HinhAnhSanPhams
                        .FirstOrDefaultAsync(h => h.SanPhamId == id && h.LaAnhChinh);

                    var oldImg = mainImg?.DuongDanAnh;
                    var processedMain = await ProcessImageUrlAsync(model.DuongDanAnh);

                    if (mainImg != null)
                    {
                        if (!string.Equals(oldImg, processedMain, StringComparison.OrdinalIgnoreCase))
                        {
                            DeleteLocalProductImage(oldImg);
                        }
                        mainImg.DuongDanAnh = processedMain;
                    }
                    else
                    {
                        _context.HinhAnhSanPhams.Add(new HinhAnhSanPham
                        {
                            SanPhamId = id,
                            DuongDanAnh = processedMain,
                            LaAnhChinh = true,
                            ThuTuHienThi = 1,
                            NgayTao = DateTime.Now
                        });
                    }
                }

                // Cập nhật các ảnh phụ nếu có truyền
                if (model.HinhAnhPhu != null)
                {
                    var oldSubImgs = await _context.HinhAnhSanPhams
                        .Where(h => h.SanPhamId == id && !h.LaAnhChinh)
                        .ToListAsync();

                    foreach (var os in oldSubImgs)
                    {
                        DeleteLocalProductImage(os.DuongDanAnh);
                    }
                    _context.HinhAnhSanPhams.RemoveRange(oldSubImgs);

                    int order = 2;
                    foreach (var subImg in model.HinhAnhPhu)
                    {
                        var processedSub = await ProcessImageUrlAsync(subImg);
                        if (!string.IsNullOrWhiteSpace(processedSub))
                        {
                            _context.HinhAnhSanPhams.Add(new HinhAnhSanPham
                            {
                                SanPhamId = id,
                                DuongDanAnh = processedSub,
                                LaAnhChinh = false,
                                ThuTuHienThi = order++,
                                NgayTao = DateTime.Now
                            });
                        }
                    }
                }

                // Cập nhật phân loại hàng 2 tầng nếu có truyền
                if (model.TenNhomPhanLoai1 != null)
                {
                    product.TenNhomPhanLoai1 = string.IsNullOrWhiteSpace(model.TenNhomPhanLoai1) ? null : model.TenNhomPhanLoai1.Trim();
                }
                if (model.TenNhomPhanLoai2 != null)
                {
                    product.TenNhomPhanLoai2 = string.IsNullOrWhiteSpace(model.TenNhomPhanLoai2) ? null : model.TenNhomPhanLoai2.Trim();
                }

                // Cập nhật danh sách biến thể sản phẩm nếu có
                if (model.BienThes != null && model.BienThes.Count > 0)
                {
                    var existingVariants = await _context.BienTheSanPhams.Where(b => b.SanPhamId == id).ToListAsync();
                    var incomingIds = model.BienThes
                        .Where(b => b.BienTheId.HasValue && b.BienTheId.Value > 0)
                        .Select(b => b.BienTheId!.Value)
                        .ToHashSet();

                    // Các biến thể cũ không còn trong danh sách -> Đánh dấu ngừng bán (soft delete)
                    foreach (var oldVar in existingVariants)
                    {
                        if (!incomingIds.Contains(oldVar.BienTheId))
                        {
                            oldVar.TrangThai = false;
                        }
                    }

                    foreach (var bt in model.BienThes)
                    {
                        if (string.IsNullOrWhiteSpace(bt.GiaTri1)) continue;

                        string? btImg = null;
                        if (!string.IsNullOrWhiteSpace(bt.HinhAnh))
                        {
                            btImg = await ProcessImageUrlAsync(bt.HinhAnh);
                        }

                        var g1 = bt.GiaTri1.Trim();
                        var safeG1 = g1.Length > 100 ? g1.Substring(0, 100) : g1;
                        var g2 = bt.GiaTri2?.Trim();
                        var safeG2 = string.IsNullOrWhiteSpace(g2) ? null : (g2.Length > 100 ? g2.Substring(0, 100) : g2);
                        var sku = bt.SKU?.Trim();
                        var safeSku = string.IsNullOrWhiteSpace(sku) ? null : (sku.Length > 50 ? sku.Substring(0, 50) : sku);
                        var isbn = bt.ISBN?.Trim();
                        var safeIsbn = string.IsNullOrWhiteSpace(isbn) ? null : (isbn.Length > 30 ? isbn.Substring(0, 30) : isbn);
                        var note = bt.GhiChuTinhTrang?.Trim();
                        var safeNote = string.IsNullOrWhiteSpace(note) ? null : (note.Length > 500 ? note.Substring(0, 500) : note);

                        if (bt.BienTheId.HasValue && bt.BienTheId.Value > 0)
                        {
                            var existing = existingVariants.FirstOrDefault(b => b.BienTheId == bt.BienTheId.Value);
                            if (existing != null)
                            {
                                existing.TenNhom1 = !string.IsNullOrWhiteSpace(bt.TenNhom1) ? (bt.TenNhom1.Trim().Length > 50 ? bt.TenNhom1.Trim().Substring(0, 50) : bt.TenNhom1.Trim()) : product.TenNhomPhanLoai1;
                                existing.GiaTri1 = safeG1;
                                existing.TenNhom2 = !string.IsNullOrWhiteSpace(bt.TenNhom2) ? (bt.TenNhom2.Trim().Length > 50 ? bt.TenNhom2.Trim().Substring(0, 50) : bt.TenNhom2.Trim()) : product.TenNhomPhanLoai2;
                                existing.GiaTri2 = safeG2;
                                existing.SKU = safeSku;
                                existing.ISBN = safeIsbn;
                                existing.Gia = bt.Gia;
                                existing.GiaKhuyenMai = bt.GiaKhuyenMai;
                                existing.SoLuongTon = bt.SoLuongTon;
                                if (!string.IsNullOrWhiteSpace(btImg)) existing.HinhAnh = btImg;
                                if (bt.KhoiLuong.HasValue && bt.KhoiLuong.Value > 0) existing.KhoiLuong = bt.KhoiLuong.Value;
                                existing.GhiChuTinhTrang = safeNote;
                                if (bt.TrangThai.HasValue) existing.TrangThai = bt.TrangThai.Value;
                            }
                        }
                        else
                        {
                            var newVar = new BienTheSanPham
                            {
                                SanPhamId = product.SanPhamId,
                                TenNhom1 = !string.IsNullOrWhiteSpace(bt.TenNhom1) ? (bt.TenNhom1.Trim().Length > 50 ? bt.TenNhom1.Trim().Substring(0, 50) : bt.TenNhom1.Trim()) : product.TenNhomPhanLoai1,
                                GiaTri1 = safeG1,
                                TenNhom2 = !string.IsNullOrWhiteSpace(bt.TenNhom2) ? (bt.TenNhom2.Trim().Length > 50 ? bt.TenNhom2.Trim().Substring(0, 50) : bt.TenNhom2.Trim()) : product.TenNhomPhanLoai2,
                                GiaTri2 = safeG2,
                                SKU = safeSku,
                                ISBN = safeIsbn,
                                Gia = bt.Gia,
                                GiaKhuyenMai = bt.GiaKhuyenMai,
                                SoLuongTon = bt.SoLuongTon,
                                SoLuongDaBan = 0,
                                HinhAnh = btImg,
                                KhoiLuong = (bt.KhoiLuong.HasValue && bt.KhoiLuong.Value > 0) ? bt.KhoiLuong.Value : product.KhoiLuong,
                                GhiChuTinhTrang = safeNote,
                                TrangThai = bt.TrangThai ?? true,
                                NgayTao = DateTime.Now
                            };
                            _context.BienTheSanPhams.Add(newVar);
                        }
                    }

                    // Tự động tính lại Giá thấp nhất và Tổng tồn kho trên SanPham cha
                    var activeVars = model.BienThes.Where(b => b.TrangThai != false).ToList();
                    if (activeVars.Count > 0)
                    {
                        var minPrice = activeVars.Min(b => b.Gia);
                        var totalStock = activeVars.Sum(b => b.SoLuongTon);
                        product.Gia = minPrice;
                        product.SoLuongTon = totalStock;
                    }
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(product, "Cập nhật truyện thành công!"));
            }
            catch (Exception ex)
            {
                var sb = new System.Text.StringBuilder();
                for (var curr = ex; curr != null; curr = curr.InnerException)
                {
                    if (!string.IsNullOrWhiteSpace(curr.Message))
                    {
                        if (sb.Length > 0) sb.Append(" --> ");
                        sb.Append(curr.Message);
                    }
                }
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {sb}"));
            }
        }

        // ==============================================================
        // 7b. PUT: api/seller/products/{id}/discount (Thay đổi giá giảm nhanh)
        // ==============================================================
        [HttpPut("products/{id}/discount")]
        public async Task<IActionResult> UpdateDiscount(int id, [FromBody] UpdateDiscountDto model)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var product = await _context.SanPhams.FindAsync(id);
                if (product == null || product.CuaHangId != shop!.CuaHangId)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy tác phẩm này trong gian hàng của bạn"));
                }

                // 1. Trường hợp hủy khuyến mãi (đưa về giá gốc)
                if (!model.GiaKhuyenMai.HasValue && !model.PhanTramGiamGia.HasValue && !model.SoTienGiam.HasValue)
                {
                    product.GiaKhuyenMai = null;
                    product.KhuyenMaiTuNgay = null;
                    product.KhuyenMaiDenNgay = null;
                    product.NgayCapNhat = DateTime.Now;

                    await _context.SaveChangesAsync();
                    return Ok(ApiResponse<object>.Ok(new
                    {
                        product.SanPhamId,
                        product.TenSanPham,
                        product.Gia,
                        GiaKhuyenMai = (decimal?)null,
                        KhuyenMaiTuNgay = (DateTime?)null,
                        KhuyenMaiDenNgay = (DateTime?)null
                    }, "Đã hủy khuyến mãi và khôi phục giá gốc sản phẩm!"));
                }

                // 2. Xác định giá sau giảm từ các hình thức giảm giá
                decimal finalSalePrice;

                if (model.PhanTramGiamGia.HasValue && model.PhanTramGiamGia.Value > 0)
                {
                    var pct = model.PhanTramGiamGia.Value;
                    if (pct <= 0 || pct > 90)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Phần trăm giảm giá phải lớn hơn 0% và không được vượt quá 90% theo quy định thương mại điện tử."));
                    }
                    finalSalePrice = Math.Round((product.Gia * (1m - pct / 100m)) / 1000m, 0) * 1000m;
                }
                else if (model.SoTienGiam.HasValue && model.SoTienGiam.Value > 0)
                {
                    var discountAmt = model.SoTienGiam.Value;
                    if (discountAmt <= 0)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Số tiền giảm phải lớn hơn 0 VNĐ."));
                    }
                    if (discountAmt >= product.Gia)
                    {
                        return BadRequest(ApiResponse<object>.Fail($"Số tiền giảm ({discountAmt:N0}đ) phải nhỏ hơn giá gốc của sách ({product.Gia:N0}đ)."));
                    }
                    finalSalePrice = product.Gia - discountAmt;
                }
                else if (model.GiaKhuyenMai.HasValue)
                {
                    finalSalePrice = model.GiaKhuyenMai.Value;
                }
                else
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng cung cấp mức giảm giá hoặc giá khuyến mãi hợp lệ."));
                }

                // 3. Kiểm tra các điều kiện ràng buộc bắt buộc:
                // - Giá sau giảm phải nhỏ hơn giá gốc (Số tiền giảm < Giá gốc)
                // - Giá sau giảm phải >= 1.000 VNĐ
                // - Mức giảm giá: 0 < PhanTramGiamGia <= 90%
                if (finalSalePrice >= product.Gia)
                {
                    return BadRequest(ApiResponse<object>.Fail($"Giá sau giảm ({finalSalePrice:N0}đ) phải nhỏ hơn giá gốc của sách ({product.Gia:N0}đ)."));
                }

                if (finalSalePrice < 1000)
                {
                    return BadRequest(ApiResponse<object>.Fail($"Giá sau giảm ({finalSalePrice:N0}đ) không được nhỏ hơn 1.000 VNĐ."));
                }

                var calculatedPercent = Math.Round(((product.Gia - finalSalePrice) / product.Gia) * 100m, 2);
                if (calculatedPercent > 90m)
                {
                    return BadRequest(ApiResponse<object>.Fail($"Mức giảm giá không được vượt quá 90% giá gốc theo quy định thương mại điện tử (hiện giảm {calculatedPercent:N1}%)."));
                }
                if (calculatedPercent <= 0m)
                {
                    return BadRequest(ApiResponse<object>.Fail("Mức giảm giá phải lớn hơn 0%."));
                }

                if (model.KhuyenMaiTuNgay.HasValue && model.KhuyenMaiDenNgay.HasValue && model.KhuyenMaiDenNgay < model.KhuyenMaiTuNgay)
                {
                    return BadRequest(ApiResponse<object>.Fail("Ngày kết thúc khuyến mãi phải lớn hơn hoặc bằng ngày bắt đầu."));
                }

                product.GiaKhuyenMai = finalSalePrice;
                product.KhuyenMaiTuNgay = model.KhuyenMaiTuNgay;
                product.KhuyenMaiDenNgay = model.KhuyenMaiDenNgay;
                product.NgayCapNhat = DateTime.Now;

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(new
                {
                    product.SanPhamId,
                    product.TenSanPham,
                    product.Gia,
                    product.GiaKhuyenMai,
                    PhanTramGiam = calculatedPercent,
                    KhuyenMaiTuNgay = model.KhuyenMaiTuNgay,
                    KhuyenMaiDenNgay = model.KhuyenMaiDenNgay
                }, "Cập nhật giá giảm thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 8. DELETE: api/seller/products/{id} (U074: Xóa truyện - Áp dụng Soft Delete an toàn tránh xung đột FK)
        // ==============================================================
        [HttpDelete("products/{id}")]
        public async Task<IActionResult> DeleteProduct(int id)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var product = await _context.SanPhams.FindAsync(id);
                if (product == null || product.CuaHangId != shop!.CuaHangId)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy tác phẩm này trong gian hàng của bạn"));
                }

                // Kiểm tra xem sản phẩm đã phát sinh đơn hàng hoặc đánh giá chưa
                var hasOrders = await _context.ChiTietDonHangs.AnyAsync(c => c.SanPhamId == id);
                var hasReviews = await _context.DanhGias.AnyAsync(d => d.SanPhamId == id);

                if (hasOrders || hasReviews)
                {
                    // Áp dụng CƠ CHẾ XÓA MỀM (Soft Delete):
                    // Bảo toàn toàn vẹn dữ liệu đơn hàng và đánh giá lịch sử, tránh lỗi Foreign Key Constraint (500)
                    product.TrangThai = "NgungKinhDoanh";
                    product.TrangThaiHoatDong = false;
                    product.SoLuongTon = 0;
                    product.NgayCapNhat = DateTime.Now;

                    // Vô hiệu hóa và đưa tồn kho các biến thể phân loại về 0
                    var variants = await _context.BienTheSanPhams.Where(b => b.SanPhamId == id).ToListAsync();
                    foreach (var v in variants)
                    {
                        v.TrangThai = false;
                        v.SoLuongTon = 0;
                    }

                    // Dọn dẹp sản phẩm này khỏi giỏ hàng của người mua để tránh đặt mua nhầm
                    var cartItems = await _context.ChiTietGioHangs.Where(c => c.SanPhamId == id).ToListAsync();
                    if (cartItems.Any())
                    {
                        _context.ChiTietGioHangs.RemoveRange(cartItems);
                    }

                    await _context.SaveChangesAsync();
                    return Ok(ApiResponse<object>.Ok(new
                    {
                        product.SanPhamId,
                        product.TenSanPham,
                        product.TrangThai,
                        product.TrangThaiHoatDong,
                        isSoftDeleted = true
                    }, "Tác phẩm đã từng phát sinh đơn hàng hoặc đánh giá, hệ thống đã chuyển sang trạng thái Ngừng kinh doanh (Xóa mềm) để bảo toàn lịch sử giao dịch."));
                }
                else
                {
                    // Nếu truyện chưa từng phát sinh đơn hàng hay đánh giá, dọn dẹp các bảng phụ thuộc trước khi xóa
                    try
                    {
                        var cartItems = await _context.ChiTietGioHangs.Where(c => c.SanPhamId == id).ToListAsync();
                        if (cartItems.Any()) _context.ChiTietGioHangs.RemoveRange(cartItems);

                        var wishlists = await _context.YeuThichs.Where(y => y.SanPhamId == id).ToListAsync();
                        if (wishlists.Any()) _context.YeuThichs.RemoveRange(wishlists);

                        var variants = await _context.BienTheSanPhams.Where(b => b.SanPhamId == id).ToListAsync();
                        if (variants.Any()) _context.BienTheSanPhams.RemoveRange(variants);

                        var imgs = await _context.HinhAnhSanPhams.Where(h => h.SanPhamId == id).ToListAsync();
                        foreach (var img in imgs)
                        {
                            DeleteLocalProductImage(img.DuongDanAnh);
                        }
                        _context.HinhAnhSanPhams.RemoveRange(imgs);

                        _context.SanPhams.Remove(product);
                        await _context.SaveChangesAsync();
                        return Ok(ApiResponse<object>.Ok(null, "Đã xóa hoàn toàn truyện khỏi cửa hàng"));
                    }
                    catch (DbUpdateException)
                    {
                        // Fallback an toàn: Nếu vẫn có bảng khác tham chiếu FK, tự động chuyển sang Xóa mềm (Soft Delete)
                        _context.ChangeTracker.Clear();
                        var freshProduct = await _context.SanPhams.FindAsync(id);
                        if (freshProduct != null)
                        {
                            freshProduct.TrangThai = "NgungKinhDoanh";
                            freshProduct.TrangThaiHoatDong = false;
                            freshProduct.SoLuongTon = 0;
                            freshProduct.NgayCapNhat = DateTime.Now;

                            var freshVariants = await _context.BienTheSanPhams.Where(b => b.SanPhamId == id).ToListAsync();
                            foreach (var v in freshVariants)
                            {
                                v.TrangThai = false;
                                v.SoLuongTon = 0;
                            }

                            await _context.SaveChangesAsync();
                        }
                        return Ok(ApiResponse<object>.Ok(new
                        {
                            SanPhamId = id,
                            TrangThai = "NgungKinhDoanh",
                            isSoftDeleted = true
                        }, "Đã chuyển tác phẩm sang trạng thái Ngừng kinh doanh (Xóa mềm) do có dữ liệu liên kết tham chiếu."));
                    }
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ khi xóa truyện: {ex.Message}"));
            }
        }

        // ==============================================================
        // 9. GET: api/seller/orders (U080: Quản lý đơn hàng của Shop từ JWT)
        // ==============================================================
        [HttpGet("orders")]
        public async Task<IActionResult> GetShopOrders([FromQuery] int? shopId)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                int targetShopId = shop!.CuaHangId;

                var orders = await _context.DonHangs
                    .Where(o => o.CuaHangId == targetShopId)
                    .OrderByDescending(o => o.NgayDat)
                    .ToListAsync();

                var orderIds = orders.Select(o => o.DonHangId).ToList();
                var details = await _context.ChiTietDonHangs
                    .Where(c => orderIds.Contains(c.DonHangId))
                    .ToListAsync();

                var result = orders.Select(o => new
                {
                    o.DonHangId,
                    o.NguoiDungId,
                    o.TenNguoiNhan,
                    o.SoDienThoaiNhan,
                    o.DiaChiGiaoHang,
                    o.TienHang,
                    o.PhiVanChuyen,
                    o.TienGiam,
                    o.TongTien,
                    o.PhuongThucThanhToan,
                    o.TrangThaiThanhToan,
                    o.TrangThaiDonHang,
                    o.NgayDat,
                    o.NgayCapNhat,
                    TrangThaiQuyetToan = o.TrangThaiQuyetToan ?? "ChuaQuyetToan",
                    o.NgayGiaoHang,
                    o.NgayYeuCauQuyetToan,
                    o.NgayQuyetToan,
                    o.TyLeHoaHong,
                    o.TienHoaHong,
                    o.SoTienQuyetToan,
                    o.KyHoaHongId,
                    ShopNganHang = shop.NganHang,
                    ShopSoTaiKhoan = shop.SoTaiKhoan,
                    ShopTenChuTaiKhoan = shop.TenChuTaiKhoan,
                    Items = details.Where(c => c.DonHangId == o.DonHangId).Select(c => new
                    {
                        c.ChiTietDonHangId,
                        c.SanPhamId,
                        c.BienTheId,
                        c.TenBienThe,
                        c.TenSanPham,
                        c.SoLuong,
                        c.DonGia,
                        c.ThanhTien
                    }).ToList()
                }).ToList();

                return Ok(ApiResponse<object>.Ok(result, "Lấy danh sách đơn hàng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 10. PUT: api/seller/orders/{id}/status (U082, U083, U084: Cập nhật trạng thái đơn)
        // ==============================================================
        [HttpPut("orders/{id}/status")]
        public async Task<IActionResult> UpdateOrderStatus(int id, [FromBody] UpdateOrderStatusDto model)
        {
            try
            {
                var order = await _context.DonHangs.FindAsync(id);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng"));
                }

                // Nếu người bán chọn hủy đơn hàng, kích hoạt toàn bộ quy trình hoàn tồn kho, hoàn voucher và hủy ký quỹ
                if (model.NewStatus == "DaHuy")
                {
                    var (cancelSuccess, cancelMsg) = await _walletService.CancelOrderAndRollbackAsync(id, "Seller", "Người bán hủy đơn hàng");
                    if (!cancelSuccess)
                    {
                        return BadRequest(ApiResponse<object>.Fail(cancelMsg));
                    }
                    return Ok(ApiResponse<object>.Ok(order, cancelMsg));
                }

                var oldStatus = order.TrangThaiDonHang;
                order.TrangThaiDonHang = model.NewStatus;
                order.NgayCapNhat = DateTime.Now;

                // Nếu người bán chuyển sang trạng thái Hoàn thành / Đã giao thì ghi nhận mốc thời gian giao hàng
                if (model.NewStatus == "HoanThanh" || model.NewStatus == "DaGiao")
                {
                    order.NgayGiaoHang ??= DateTime.Now;
                    if (string.IsNullOrEmpty(order.TrangThaiQuyetToan))
                    {
                        order.TrangThaiQuyetToan = "ChuaQuyetToan";
                    }
                }

                // Ghi nhận lịch sử đơn hàng
                _context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = id,
                    TrangThai = model.NewStatus,
                    GhiChu = $"Người bán chuyển trạng thái từ {oldStatus} sang {model.NewStatus}",
                    ThoiGianCapNhat = DateTime.Now
                });

                // Thông báo cho khách hàng (U057)
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = order.NguoiDungId,
                    TieuDe = $"Đơn hàng #{order.DonHangId} đã chuyển trạng thái",
                    NoiDung = $"Đơn hàng của bạn hiện đang ở trạng thái: {model.NewStatus}.",
                    LoaiThongBao = "DonHang",
                    MaThamChieu = order.DonHangId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });

                await _context.SaveChangesAsync();

                // Gửi email cập nhật trạng thái đơn hàng cho Khách hàng (chạy nền bất đồng bộ)
                try
                {
                    var customer = await _context.NguoiDungs.FindAsync(order.NguoiDungId);
                    if (customer != null && !string.IsNullOrWhiteSpace(customer.Email))
                    {
                        var emailSvc = HttpContext.RequestServices.GetService<Bookora.Api.Services.EmailService>();
                        if (emailSvc != null)
                        {
                            var cEmail = customer.Email;
                            var cName = customer.HoTen ?? "Quý khách";
                            var oId = order.DonHangId;
                            var newSt = model.NewStatus;
                            _ = Task.Run(async () =>
                            {
                                try
                                {
                                    await emailSvc.SendOrderStatusUpdatedEmailAsync(cEmail, cName, oId, newSt);
                                }
                                catch (Exception ex)
                                {
                                    Console.WriteLine($"[SellerController] Lỗi gửi email trạng thái đơn #{oId} ({cEmail}): {ex.Message}");
                                }
                            });
                        }
                    }
                }
                catch { }

                // Kích hoạt Dòng tiền tự động nếu đơn hàng hoàn thành
                if (model.NewStatus == "HoanThanh" || model.NewStatus == "DaGiao")
                {
                    try
                    {
                        await _walletService.CreditOrderPayoutAsync(order);
                    }
                    catch (Exception ex)
                    {
                        Console.WriteLine("[Wallet Error] Seller order status completed payout error: " + ex.Message);
                    }
                }

                return Ok(ApiResponse<object>.Ok(order, $"Đơn hàng #{id} đã cập nhật sang trạng thái {model.NewStatus}"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 10a. POST: api/seller/orders/{id}/request-payout (Đồng bộ đối soát đơn hàng vào Ví Tiền)
        // ==============================================================
        [HttpPost("orders/{id}/request-payout")]
        public async Task<IActionResult> RequestPayout(int id, [FromBody] RequestPayoutDto? model)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var order = await _context.DonHangs.FirstOrDefaultAsync(o => o.DonHangId == id && o.CuaHangId == shop!.CuaHangId);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng của shop bạn"));
                }

                if (order.TrangThaiDonHang != "HoanThanh" && order.TrangThaiDonHang != "DaGiao")
                {
                    return BadRequest(ApiResponse<object>.Fail("Chỉ có thể yêu cầu quyết toán khi đơn hàng đã giao thành công"));
                }

                // Kiểm tra xem người mua có khiếu nại hoặc đổi trả đang mở không
                var hasActiveComplaint = await _context.LienHes
                    .AnyAsync(k => k.DonHangId == id && k.TrangThai == 0);
                var hasActiveReturn = await _context.DoiTras
                    .AnyAsync(d => d.DonHangId == id && d.TrangThai != "TuChoi");

                if (hasActiveComplaint || hasActiveReturn)
                {
                    return BadRequest(ApiResponse<object>.Fail("Đơn hàng hiện đang có khiếu nại hoặc yêu cầu đổi trả chưa giải quyết xong. Không thể yêu cầu quyết toán lúc này."));
                }

                // Cập nhật thông tin tài khoản nhận tiền của Shop nếu có nhập
                if (model != null)
                {
                    if (!string.IsNullOrWhiteSpace(model.NganHang)) shop!.NganHang = model.NganHang.Trim();
                    if (!string.IsNullOrWhiteSpace(model.SoTaiKhoan)) shop!.SoTaiKhoan = model.SoTaiKhoan.Trim();
                    if (!string.IsNullOrWhiteSpace(model.TenChuTaiKhoan)) shop!.TenChuTaiKhoan = model.TenChuTaiKhoan.Trim();
                    await _context.SaveChangesAsync();
                }

                // Tự động kiểm tra giải phóng ký quỹ các đơn đủ hạn 3 ngày vào Ví
                await _walletService.ProcessEscrowMaturityAsync(shop!.CuaHangId);
                var wallet = await _walletService.GetOrCreateWalletAsync(shop!.CuaHangId);

                return Ok(ApiResponse<object>.Ok(new
                {
                    order.DonHangId,
                    order.TrangThaiQuyetToan,
                    order.SoTienQuyetToan,
                    wallet.SoDuKhaDung,
                    wallet.SoDuDangCho,
                    wallet.TongDoanhThu
                }, "Đơn hàng đã được đối soát vào Ví Tiền Gian Hàng của bạn. Bạn có thể tạo lệnh rút tiền từ Ví Tiền Seller bất cứ lúc nào!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 10b. POST: api/seller/orders/{id}/confirm-returned-stock (Người bán xác nhận đã nhận lại hàng từ ĐVVC -> Hoàn tồn kho)
        // ==============================================================
        [HttpPost("orders/{id:int}/confirm-returned-stock")]
        public async Task<IActionResult> ConfirmReturnedStock(int id)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var order = await _context.DonHangs.FirstOrDefaultAsync(o => o.DonHangId == id && o.CuaHangId == shop!.CuaHangId);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng của shop bạn"));
                }

                // Kiểm tra xem đơn hàng đã hoàn tồn kho chưa
                if (order.GhiChu != null && order.GhiChu.Contains("[Đã nhận lại hàng và hoàn tồn kho]"))
                {
                    return BadRequest(ApiResponse<object>.Fail("Đơn hàng này đã được xác nhận nhận lại hàng và hoàn tồn kho trước đó rồi."));
                }

                // Cộng lại tồn kho đúng biến thể và sản phẩm
                var details = await _context.ChiTietDonHangs.Where(c => c.DonHangId == id).ToListAsync();
                foreach (var detail in details)
                {
                    if (detail.BienTheId.HasValue && detail.BienTheId.Value > 0)
                    {
                        var bt = await _context.BienTheSanPhams.FindAsync(detail.BienTheId.Value);
                        if (bt != null)
                        {
                            bt.SoLuongTon += detail.SoLuong;
                            bt.SoLuongDaBan = Math.Max(0, bt.SoLuongDaBan - detail.SoLuong);
                        }
                    }

                    var prod = await _context.SanPhams.FindAsync(detail.SanPhamId);
                    if (prod != null)
                    {
                        prod.SoLuongTon += detail.SoLuong;
                        prod.SoLuongDaBan = Math.Max(0, prod.SoLuongDaBan - detail.SoLuong);
                    }
                }

                // Cập nhật ghi chú và lịch sử đơn hàng
                string stockTag = "[Đã nhận lại hàng và hoàn tồn kho]";
                if (order.GhiChu != null && order.GhiChu.Contains("[Chờ người bán xác nhận nhận lại hàng để hoàn tồn kho]"))
                {
                    order.GhiChu = order.GhiChu.Replace("[Chờ người bán xác nhận nhận lại hàng để hoàn tồn kho]", stockTag);
                }
                else
                {
                    order.GhiChu = string.IsNullOrWhiteSpace(order.GhiChu) ? stockTag : $"{order.GhiChu} | {stockTag}";
                }
                order.NgayCapNhat = DateTime.Now;

                _context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = id,
                    TrangThai = order.TrangThaiDonHang,
                    GhiChu = $"Shop '{shop!.TenCuaHang}' đã xác nhận nhận lại kiện hàng bưu cục hoàn về kho thành công. Hệ thống đã tự động hoàn lại số lượng tồn kho.",
                    ThoiGianCapNhat = DateTime.Now
                });

                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(order, "Đã xác nhận nhận lại hàng thành công! Số lượng tồn kho sản phẩm đã được tự động cộng lại."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 10b. GET: api/seller/notifications (Thông báo thực tế người bán từ JWT)
        // ==============================================================
        [HttpGet("notifications")]
        public async Task<IActionResult> GetSellerNotifications()
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var notifs = new List<object>();

                if (shop != null)
                {
                    // 1. Đơn hàng mới cần xác nhận đóng gói
                    var pendingOrders = await _context.DonHangs
                        .Where(o => o.CuaHangId == shop.CuaHangId && (o.TrangThaiDonHang == "ChoXacNhan" || o.TrangThaiDonHang == "DangXuLy"))
                        .OrderByDescending(o => o.NgayDat)
                        .Take(5)
                        .ToListAsync();

                    foreach (var o in pendingOrders)
                    {
                        notifs.Add(new
                        {
                            id = $"order_{o.DonHangId}",
                            title = $"Đơn hàng #{o.DonHangId} cần chuẩn bị",
                            desc = $"Đơn trị giá {o.TongTien:N0}đ đang ở trạng thái {o.TrangThaiDonHang}. Vui lòng xác nhận và đóng gói giao khách.",
                            time = o.NgayDat.ToString("HH:mm dd/MM"),
                            type = "order",
                            targetTab = "sellerOrders",
                            isRead = false
                        });
                    }

                    // 2. Yêu cầu đổi trả hoặc đơn bị hủy
                    var returnOrders = await _context.DonHangs
                        .Where(o => o.CuaHangId == shop.CuaHangId && (o.TrangThaiDonHang == "YeuCauDoiTra" || o.TrangThaiDonHang == "DaHuy"))
                        .OrderByDescending(o => o.NgayCapNhat ?? o.NgayDat)
                        .Take(3)
                        .ToListAsync();

                    foreach (var o in returnOrders)
                    {
                        notifs.Add(new
                        {
                            id = $"return_{o.DonHangId}",
                            title = o.TrangThaiDonHang == "YeuCauDoiTra" ? $"Yêu cầu đổi trả đơn #{o.DonHangId}" : $"Đơn #{o.DonHangId} đã hủy",
                            desc = o.TrangThaiDonHang == "YeuCauDoiTra" ? "Khách hàng gửi yêu cầu đổi trả sách. Vui lòng kiểm tra và xử lý." : "Đơn hàng đã được ghi nhận hủy bỏ.",
                            time = (o.NgayCapNhat ?? o.NgayDat).ToString("HH:mm dd/MM"),
                            type = "alert",
                            targetTab = "sellerOrders",
                            isRead = false
                        });
                    }

                    // 3. Cảnh báo truyện sắp hết hàng (SoLuongTon <= 5)
                    var lowStockProducts = await _context.SanPhams
                        .Where(p => p.CuaHangId == shop.CuaHangId && p.TrangThaiHoatDong && p.SoLuongTon <= 5)
                        .OrderBy(p => p.SoLuongTon)
                        .Take(3)
                        .ToListAsync();

                    foreach (var p in lowStockProducts)
                    {
                        notifs.Add(new
                        {
                            id = $"stock_{p.SanPhamId}",
                            title = "Cảnh báo sắp hết hàng",
                            desc = $"Truyện \"{p.TenSanPham}\" chỉ còn {p.SoLuongTon} cuốn trong kho.",
                            time = "Kho hàng",
                            type = "stock",
                            targetTab = "sellerProducts",
                            isRead = false
                        });
                    }

                    // 4. Truyện tranh đang chờ kiểm duyệt
                    var pendingProducts = await _context.SanPhams
                        .Where(p => p.CuaHangId == shop.CuaHangId && (p.TrangThai == "Pending" || p.TrangThai == "ChoDuyet"))
                        .Take(3)
                        .ToListAsync();

                    if (pendingProducts.Count > 0)
                    {
                        notifs.Add(new
                        {
                            id = "products_pending",
                            title = "Truyện đang chờ duyệt",
                            desc = $"Shop có {pendingProducts.Count} tựa truyện đang chờ Quản trị viên kiểm duyệt nội dung.",
                            time = "Đang duyệt",
                            type = "approval",
                            targetTab = "sellerProducts",
                            isRead = false
                        });
                    }
                }

                // 5. Thông báo trực tiếp từ bảng ThongBao (Duyệt rút tiền, quyết toán, hoàn tiền...)
                int sellerUserId = shop != null ? shop.NguoiBanId : (GetCurrentUserId() ?? 0);
                if (sellerUserId > 0)
                {
                    var dbNotifs = await _context.ThongBaos
                        .Where(t => t.NguoiDungId == sellerUserId || t.NguoiDungId == 0)
                        .OrderByDescending(t => t.NgayTao)
                        .Take(15)
                        .ToListAsync();

                    int insertIndex = 0;
                    foreach (var t in dbNotifs)
                    {
                        string target = "sellerDashboard";
                        if (t.LoaiThongBao == "RutTien") target = "sellerWallet";
                        else if (t.LoaiThongBao == "DonHang") target = "sellerOrders";

                        notifs.Insert(insertIndex++, new
                        {
                            id = $"db_{t.ThongBaoId}",
                            title = t.TieuDe,
                            desc = t.NoiDung,
                            time = t.NgayTao.ToString("HH:mm dd/MM"),
                            type = t.LoaiThongBao ?? "system",
                            targetTab = target,
                            isRead = t.DaDoc
                        });
                    }
                }

                return Ok(ApiResponse<object>.Ok(notifs, "Lấy thông báo người bán thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 11. GET: api/seller/vouchers?shopId={shopId} (U089: Danh sách Voucher của Shop)
        // ==============================================================
        [HttpGet("vouchers")]
        public async Task<IActionResult> GetShopVouchers([FromQuery] int? shopId, [FromQuery] int? userId)
        {
            try
            {
                var effectiveSellerUserId = GetCurrentUserId() ?? (userId > 0 ? userId : (int?)null);
                CuaHang? sellerShop = null;

                if (effectiveSellerUserId.HasValue && effectiveSellerUserId.Value > 0)
                {
                    sellerShop = await _context.CuaHangs
                        .Where(c => c.NguoiBanId == effectiveSellerUserId.Value && c.TrangThai)
                        .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                        .ThenByDescending(c => c.CuaHangId)
                        .FirstOrDefaultAsync();
                }

                if (sellerShop == null && shopId.HasValue && shopId.Value > 0)
                {
                    sellerShop = await _context.CuaHangs.FindAsync(shopId.Value);
                }

                if (sellerShop == null && shopId.HasValue && shopId.Value > 0)
                {
                    sellerShop = await _context.CuaHangs.FirstOrDefaultAsync(c => c.NguoiBanId == shopId.Value);
                }

                if (sellerShop == null)
                {
                    return Ok(ApiResponse<object>.Ok(new List<object>(), "Lấy danh sách mã giảm giá thành công"));
                }

                int targetShopId = sellerShop.CuaHangId;

                var vouchers = await _context.MaGiamGias
                    .Where(v => v.CuaHangId == targetShopId)
                    .OrderByDescending(v => v.NgayTao)
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(vouchers, "Lấy danh sách mã giảm giá thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 12. POST: api/seller/vouchers (U090: Tạo Voucher Shop - Cần Admin duyệt)
        // ==============================================================
        [HttpPost("vouchers")]
        public async Task<IActionResult> CreateShopVoucher([FromBody] CreateShopVoucherDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.MaCode))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập mã coupon"));
                }

                var code = model.MaCode.Trim().ToUpper();
                var existing = await _context.MaGiamGias.AnyAsync(v => v.MaCode.ToUpper() == code);
                if (existing)
                {
                    return BadRequest(ApiResponse<object>.Fail("Mã giảm giá này đã tồn tại trên hệ thống"));
                }

                // Gắn chặt CuaHangId vào đúng gian hàng của người bán đang thao tác
                var effectiveSellerUserId = GetCurrentUserId() ?? (model.UserId > 0 ? model.UserId : (int?)null);
                CuaHang? sellerShop = null;

                if (effectiveSellerUserId.HasValue && effectiveSellerUserId.Value > 0)
                {
                    sellerShop = await _context.CuaHangs
                        .Where(c => c.NguoiBanId == effectiveSellerUserId.Value && c.TrangThai)
                        .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                        .ThenByDescending(c => c.CuaHangId)
                        .FirstOrDefaultAsync();
                }

                if (sellerShop == null && model.ShopId > 0)
                {
                    sellerShop = await _context.CuaHangs.FindAsync(model.ShopId);
                }

                if (sellerShop == null && model.ShopId > 0)
                {
                    sellerShop = await _context.CuaHangs
                        .Where(c => c.NguoiBanId == model.ShopId && c.TrangThai)
                        .FirstOrDefaultAsync();
                }

                if (sellerShop == null)
                {
                    return BadRequest(ApiResponse<object>.Fail("Không tìm thấy gian hàng của bạn để phát hành mã giảm giá!"));
                }

                int targetShopId = sellerShop.CuaHangId;

                var loaiGiamGia = string.Equals(model.LoaiGiamGia, "SoTien", StringComparison.OrdinalIgnoreCase) ? "SoTien" : "PhanTram";

                if (model.DonHangToiThieu < 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Đơn hàng tối thiểu không được là số âm."));
                }

                if (model.SoLuotSuDung < 1)
                {
                    return BadRequest(ApiResponse<object>.Fail("Số lượt sử dụng tối đa phải từ 1 lượt trở lên."));
                }

                decimal? giamToiDa = model.GiamToiDa;

                if (loaiGiamGia == "PhanTram")
                {
                    if (model.GiaTriGiam < 1 || model.GiaTriGiam > 100)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Giá trị giảm theo phần trăm phải nằm trong khoảng từ 1% đến 100%."));
                    }

                    if (giamToiDa.HasValue)
                    {
                        if (giamToiDa.Value <= 0)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Mức giảm tối đa phải lớn hơn 0 VNĐ."));
                        }
                        if (model.DonHangToiThieu > 0 && giamToiDa.Value > model.DonHangToiThieu)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Mức giảm tối đa không được vượt quá giá trị đơn hàng tối thiểu."));
                        }
                    }
                }
                else // SoTien
                {
                    if (model.GiaTriGiam <= 0)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Số tiền giảm phải lớn hơn 0 VNĐ."));
                    }
                    if (model.DonHangToiThieu > 0 && model.GiaTriGiam >= model.DonHangToiThieu)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Số tiền giảm phải nhỏ hơn giá trị đơn hàng tối thiểu."));
                    }
                    giamToiDa = null; // Cố định không dùng giảm tối đa
                }

                // Kiểm tra định mức Quỹ Trợ Giá Khuyến Mãi của Shop (Yêu cầu quỹ phải >= 80% cam kết)
                if (_fundService != null)
                {
                    decimal newVoucherMaxDisc = (loaiGiamGia == "PhanTram")
                        ? (giamToiDa.HasValue && giamToiDa.Value > 0 ? giamToiDa.Value : 50000m)
                        : model.GiaTriGiam;

                    var (covOk, covMsg, _, _) = await _fundService.ValidateFundCoverageForNewVoucherAsync(
                        "Seller", targetShopId, newVoucherMaxDisc, model.SoLuotSuDung);

                    if (!covOk)
                    {
                        return BadRequest(ApiResponse<object>.Fail(covMsg));
                    }
                }

                // Voucher do shop tạo: TrangThai = false (Chờ Quản trị viên duyệt)
                var voucher = new MaGiamGia
                {
                    CuaHangId = targetShopId,
                    NguoiTaoId = sellerShop.NguoiBanId,
                    MaCode = code,
                    MoTa = !string.IsNullOrWhiteSpace(model.MoTa)
                        ? model.MoTa.Trim()
                        : $"Giảm {(loaiGiamGia == "PhanTram" ? $"{model.GiaTriGiam}%" : $"{model.GiaTriGiam:N0}đ")} cho đơn từ {model.DonHangToiThieu:N0}đ",
                    LoaiGiamGia = loaiGiamGia,
                    GiaTriGiam = model.GiaTriGiam,
                    DonHangToiThieu = model.DonHangToiThieu,
                    GiamToiDa = giamToiDa,
                    SoLuotSuDung = model.SoLuotSuDung > 0 ? model.SoLuotSuDung : 100,
                    SoLuotDaSuDung = 0,
                    NgayBatDau = DateTime.Now,
                    NgayKetThuc = DateTime.Now.AddDays(90),
                    TrangThai = false, // Chờ duyệt bởi Quản trị viên (Admin)
                    NgayTao = DateTime.Now
                };

                _context.MaGiamGias.Add(voucher);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(voucher, "Tạo mã giảm giá thành công! Mã của bạn đang chờ Quản trị viên xét duyệt trước khi có hiệu lực trên sàn."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 13. PUT: api/seller/vouchers/{id} (Cập nhật Voucher Shop)
        // ==============================================================
        [HttpPut("vouchers/{id}")]
        public async Task<IActionResult> UpdateShopVoucher(int id, [FromBody] UpdateShopVoucherDto model)
        {
            try
            {
                var (shop, _) = await GetCurrentSellerShopAsync();
                if (shop == null && model.ShopId.HasValue && model.ShopId.Value > 0)
                {
                    shop = await _context.CuaHangs.FindAsync(model.ShopId.Value);
                }
                if (shop == null && model.UserId.HasValue && model.UserId.Value > 0)
                {
                    shop = await _context.CuaHangs
                        .Where(c => c.NguoiBanId == model.UserId.Value && c.TrangThai)
                        .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                        .FirstOrDefaultAsync();
                }

                if (shop == null)
                {
                    return Unauthorized(ApiResponse<object>.Fail("Phiên đăng nhập không hợp lệ hoặc không tìm thấy gian hàng của bạn."));
                }

                var voucher = await _context.MaGiamGias.FindAsync(id);
                if (voucher == null || voucher.CuaHangId != shop.CuaHangId)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy mã giảm giá trong gian hàng của bạn."));
                }

                if (!string.IsNullOrWhiteSpace(model.MaCode))
                {
                    var code = model.MaCode.Trim().ToUpper();
                    var existing = await _context.MaGiamGias.AnyAsync(v => v.MaCode.ToUpper() == code && v.MaGiamGiaId != id);
                    if (existing)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Mã giảm giá này đã tồn tại trên hệ thống."));
                    }
                    voucher.MaCode = code;
                }

                var loaiGiamGia = !string.IsNullOrWhiteSpace(model.LoaiGiamGia)
                    ? (string.Equals(model.LoaiGiamGia, "SoTien", StringComparison.OrdinalIgnoreCase) ? "SoTien" : "PhanTram")
                    : voucher.LoaiGiamGia;

                decimal giaTriGiam = model.GiaTriGiam > 0 ? model.GiaTriGiam : voucher.GiaTriGiam;
                decimal donHangToiThieu = model.DonHangToiThieu >= 0 ? model.DonHangToiThieu : voucher.DonHangToiThieu;
                decimal? giamToiDa = model.GiamToiDa;
                int soLuotSuDung = model.SoLuotSuDung > 0 ? model.SoLuotSuDung : (voucher.SoLuotSuDung ?? 100);

                if (donHangToiThieu < 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Đơn hàng tối thiểu không được là số âm."));
                }

                if (soLuotSuDung < 1)
                {
                    return BadRequest(ApiResponse<object>.Fail("Số lượt sử dụng tối đa phải từ 1 lượt trở lên."));
                }

                if (loaiGiamGia == "PhanTram")
                {
                    if (giaTriGiam < 1 || giaTriGiam > 100)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Giá trị giảm theo phần trăm phải nằm trong khoảng từ 1% đến 100%."));
                    }

                    if (giamToiDa.HasValue)
                    {
                        if (giamToiDa.Value <= 0)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Mức giảm tối đa phải lớn hơn 0 VNĐ."));
                        }
                        if (donHangToiThieu > 0 && giamToiDa.Value > donHangToiThieu)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Mức giảm tối đa không được vượt quá giá trị đơn hàng tối thiểu."));
                        }
                    }
                }
                else // SoTien
                {
                    if (giaTriGiam <= 0)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Số tiền giảm phải lớn hơn 0 VNĐ."));
                    }
                    if (donHangToiThieu > 0 && giaTriGiam >= donHangToiThieu)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Số tiền giảm phải nhỏ hơn giá trị đơn hàng tối thiểu."));
                    }
                    giamToiDa = null; // Cố định không dùng giảm tối đa
                }

                voucher.LoaiGiamGia = loaiGiamGia;
                voucher.GiaTriGiam = giaTriGiam;
                voucher.DonHangToiThieu = donHangToiThieu;
                voucher.GiamToiDa = giamToiDa;
                voucher.SoLuotSuDung = soLuotSuDung;
                if (!string.IsNullOrWhiteSpace(model.MoTa))
                {
                    voucher.MoTa = model.MoTa.Trim();
                }
                else
                {
                    voucher.MoTa = $"Giảm {(loaiGiamGia == "PhanTram" ? $"{giaTriGiam}%" : $"{giaTriGiam:N0}đ")} cho đơn từ {donHangToiThieu:N0}đ";
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(voucher, "Cập nhật mã giảm giá thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 14. PUT: api/seller/vouchers/{id}/toggle (Kích hoạt / Ngưng áp dụng Voucher)
        // ==============================================================
        [HttpPut("vouchers/{id}/toggle")]
        public async Task<IActionResult> ToggleShopVoucherStatus(int id)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var voucher = await _context.MaGiamGias.FindAsync(id);
                if (voucher == null || voucher.CuaHangId != shop!.CuaHangId)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy mã giảm giá trong gian hàng của bạn"));
                }

                voucher.TrangThai = !voucher.TrangThai;
                await _context.SaveChangesAsync();

                string statusStr = voucher.TrangThai ? "Kích hoạt" : "Ngưng áp dụng";
                return Ok(ApiResponse<object>.Ok(voucher, $"Đã {statusStr} mã giảm giá thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 15. DELETE: api/seller/vouchers/{id} (Xóa Voucher Shop)
        // ==============================================================
        [HttpDelete("vouchers/{id}")]
        public async Task<IActionResult> DeleteShopVoucher(int id)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var voucher = await _context.MaGiamGias.FindAsync(id);
                if (voucher == null || voucher.CuaHangId != shop!.CuaHangId)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy mã giảm giá trong gian hàng của bạn"));
                }

                _context.MaGiamGias.Remove(voucher);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(null, "Đã xóa mã giảm giá thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 16. GET: api/seller/wallet (Lấy thông tin số dư ví tiền của shop)
        // ==============================================================
        [HttpGet("wallet")]
        public async Task<IActionResult> GetSellerWallet()
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                // Tự động kiểm tra giải phóng ký quỹ các đơn qua 3 ngày
                await _walletService.ProcessEscrowMaturityAsync(shop!.CuaHangId);

                // Đồng bộ và tính toán lại ví (bao gồm phân loại hạn bảo hành 3 ngày)
                await _walletService.RecalculateShopWalletAsync(shop.CuaHangId);

                var wallet = await _walletService.GetOrCreateWalletAsync(shop.CuaHangId);

                // Lấy cấu hình hoa hồng sàn (động từ hệ thống)
                decimal commissionPercent = await _walletService.GetCurrentCommissionRateAsync();

                // Lấy danh sách các Kỳ hoa hồng từ database
                var allPeriods = await _context.KyHoaHongs
                    .AsNoTracking()
                    .OrderBy(k => k.KyHoaHongId)
                    .ToListAsync();

                // Lấy toàn bộ đơn hàng của Shop để thống kê dòng tiền
                var allOrders = await _context.DonHangs
                    .Where(d => d.CuaHangId == shop.CuaHangId)
                    .OrderByDescending(d => d.NgayDat)
                    .ToListAsync();

                var completedOrders = allOrders
                    .Where(d => (d.TrangThaiDonHang == "HoanThanh" || d.TrangThaiDonHang == "DaGiao") && d.TrangThaiDonHang != "DaHuy" && d.TrangThaiDonHang != "DaDoiTra" && d.TrangThaiDonHang != "HoanTien")
                    .ToList();

                var pendingOrders = allOrders
                    .Where(d => d.TrangThaiDonHang != "HoanThanh" && d.TrangThaiDonHang != "DaGiao" && d.TrangThaiDonHang != "DaHuy" && d.TrangThaiDonHang != "DaDoiTra" && d.TrangThaiDonHang != "HoanTien" && d.TrangThaiDonHang != "YeuCauDoiTra")
                    .ToList();

                // Helper xác định đơn hàng thuộc Kỳ Hoa Hồng nào
                Bookora.Models.KyHoaHong? FindPeriodForOrder(Bookora.Models.DonHang d)
                {
                    if (d.KyHoaHongId.HasValue && d.KyHoaHongId.Value > 0)
                    {
                        var matched = allPeriods.FirstOrDefault(p => p.KyHoaHongId == d.KyHoaHongId.Value);
                        if (matched != null) return matched;
                    }
                    var orderDate = d.NgayDat;
                    var matchedDate = allPeriods.FirstOrDefault(p => orderDate >= p.NgayBatDau && (p.NgayKetThuc == null || orderDate <= p.NgayKetThuc));
                    if (matchedDate != null) return matchedDate;
                    if (d.TyLeHoaHong.HasValue)
                    {
                        var matchedRate = allPeriods.FirstOrDefault(p => p.TyLeHoaHong == d.TyLeHoaHong.Value);
                        if (matchedRate != null) return matchedRate;
                    }
                    return allPeriods.LastOrDefault();
                }

                // 1. Phân loại đơn hoàn thành theo hình thức thanh toán (QR vs COD)
                var now = DateTime.Now;

                bool IsQrPayment(string? method)
                {
                    if (string.IsNullOrWhiteSpace(method)) return false;
                    var m = method.ToLower();
                    return m.Contains("qr") || m.Contains("chuyenkhoan") || m.Contains("vietqr") || m.Contains("bank") || m.Contains("online");
                }

                var qrOrders = completedOrders.Where(d => IsQrPayment(d.PhuongThucThanhToan)).ToList();
                var codOrders = completedOrders.Where(d => !IsQrPayment(d.PhuongThucThanhToan)).ToList();

                // Chi tiết QR (Sàn đang giữ hộ thu)
                decimal qrGmv = qrOrders.Sum(d => d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0));
                decimal qrPhiVanChuyen = qrOrders.Sum(d => d.PhiVanChuyen);
                decimal qrTienHang = qrOrders.Sum(d =>
                {
                    decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                    decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                    return th <= 0 && d.TienHang > 0 ? d.TienHang : th;
                });
                decimal qrCommission = qrOrders.Sum(d =>
                {
                    decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                    decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                    if (th <= 0 && d.TienHang > 0) th = d.TienHang;
                    return d.TienHoaHong ?? Math.Round(th * (d.TyLeHoaHong ?? commissionPercent) / 100m, 0);
                });
                // LOGIC MỚI: Khách trả Sàn (GMV) gồm cả tiền ship. Sàn KHÔNG trừ ship mà trả lại ship cho Shop tự giao!
                // Sàn nợ trả Shop = Khách trả Sàn (GMV) - Hoa hồng Sàn thu = qrGmv - qrCommission
                decimal qrShopThucNhan = Math.Max(0, qrGmv - qrCommission);
                decimal qrDaKhaDung = qrOrders.Where(d => d.TrangThaiQuyetToan == "DaQuyetToan").Sum(d =>
                {
                    decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                    decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                    if (th <= 0 && d.TienHang > 0) th = d.TienHang;
                    decimal comm = d.TienHoaHong ?? Math.Round(th * (d.TyLeHoaHong ?? commissionPercent) / 100m, 0);
                    return Math.Max(0, gmv - comm);
                });
                decimal qrDangChoBaoHanh = Math.Max(0, qrShopThucNhan - qrDaKhaDung);

                // Chi tiết COD (Shop / Shipper đang giữ tiền mặt)
                decimal codGmv = codOrders.Sum(d => d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0));
                decimal codPhiVanChuyen = codOrders.Sum(d => d.PhiVanChuyen);
                decimal codTienHang = codOrders.Sum(d =>
                {
                    decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                    decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                    return th <= 0 && d.TienHang > 0 ? d.TienHang : th;
                });
                decimal codCommission = codOrders.Sum(d =>
                {
                    decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                    decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                    if (th <= 0 && d.TienHang > 0) th = d.TienHang;
                    return d.TienHoaHong ?? Math.Round(th * (d.TyLeHoaHong ?? commissionPercent) / 100m, 0);
                });
                decimal codShopThucNhan = Math.Max(0, codTienHang - codCommission); // Tiền bán sách thực của Shop
                decimal codDaKhaDung = codOrders.Where(d => d.TrangThaiQuyetToan == "DaQuyetToan").Sum(d =>
                {
                    if (d.SoTienQuyetToan.HasValue) return d.SoTienQuyetToan.Value;
                    decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                    decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                    if (th <= 0 && d.TienHang > 0) th = d.TienHang;
                    decimal comm = d.TienHoaHong ?? Math.Round(th * (d.TyLeHoaHong ?? commissionPercent) / 100m, 0);
                    return Math.Max(0, th - comm);
                });
                decimal codDangChoBaoHanh = Math.Max(0, codShopThucNhan - codDaKhaDung);

                // Tổng GMV & Hoa hồng
                decimal totalCompletedGmv = qrGmv + codGmv;
                decimal totalCommissionExpected = qrCommission + codCommission;
                decimal commissionSettled = Math.Round(completedOrders.Where(d => d.TrangThaiQuyetToan == "DaQuyetToan").Sum(d =>
                {
                    decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                    decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                    if (th <= 0 && d.TienHang > 0) th = d.TienHang;
                    return d.TienHoaHong ?? (th * (d.TyLeHoaHong ?? commissionPercent) / 100m);
                }), 0);
                decimal commissionPendingEscrow = Math.Max(0, totalCommissionExpected - commissionSettled);

                // Tính tổng số tiền Shop đã nộp bù qua chuyển khoản thành công
                decimal totalDeposited = await _context.LichSuGiaoDichs
                    .Where(l => l.CuaHangId == shop.CuaHangId && l.LoaiGiaoDich == "NopTien" && l.TrangThai == "ThanhCong")
                    .SumAsync(l => (decimal?)l.SoTien) ?? 0;

                // Cân đối công nợ ròng giữa Sàn và Shop (đã cộng tiền Shop nộp bù)
                decimal netClearingBalance = qrShopThucNhan - codCommission + totalDeposited;

                // Danh sách các đơn có khiếu nại / đổi trả đang xử lý
                var activeDisputeOrderIds = await _context.DoiTras
                    .Where(dt => dt.TrangThai != "TuChoi" && dt.TrangThai != "DaHuy" && dt.TrangThai != "HoanTat")
                    .Select(dt => dt.DonHangId)
                    .Distinct()
                    .ToListAsync();

                // Danh sách các đơn đã xác nhận đối soát sớm
                var earlyReleaseOrderIds = await _context.LichSuGiaoDichs
                    .Where(l => l.CuaHangId == shop.CuaHangId && l.DonHangId != null && l.GhiChu != null &&
                        (l.GhiChu.Contains("đối soát sớm") || l.GhiChu.Contains("sớm") || l.GhiChu.Contains("giải phóng")))
                    .Select(l => l.DonHangId!.Value)
                    .Distinct()
                    .ToListAsync();

                bool IsOrderInWarranty(Bookora.Models.DonHang d)
                {
                    if (activeDisputeOrderIds.Contains(d.DonHangId)) return false;
                    if (earlyReleaseOrderIds.Contains(d.DonHangId)) return false;
                    if (d.TrangThaiDonHang != "HoanThanh" && d.TrangThaiDonHang != "DaGiao") return false;
                    if (d.TrangThaiDonHang == "DaHuy" || d.TrangThaiDonHang == "DaDoiTra" || d.TrangThaiDonHang == "HoanTien" || d.TrangThaiDonHang == "YeuCauDoiTra") return false;

                    var completedTime = d.NgayGiaoHang ?? d.NgayCapNhat ?? d.NgayDat;
                    return completedTime.AddDays(3) > now || d.TrangThaiQuyetToan == "DangChoBaoHanh";
                }

                // Helper tính dòng tiền độc lập cho từng Kỳ
                object ComputeDongTienForOrders(List<Bookora.Models.DonHang> orderSubset, decimal defaultRate)
                {
                    var subQr = orderSubset.Where(d => IsQrPayment(d.PhuongThucThanhToan)).ToList();
                    var subCod = orderSubset.Where(d => !IsQrPayment(d.PhuongThucThanhToan)).ToList();

                    decimal subQrGmv = subQr.Sum(d => d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0));
                    decimal subQrPhiVanChuyen = subQr.Sum(d => d.PhiVanChuyen);
                    decimal subQrTienHang = subQr.Sum(d =>
                    {
                        decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                        decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                        return th <= 0 && d.TienHang > 0 ? d.TienHang : th;
                    });
                    decimal subQrCommission = subQr.Sum(d =>
                    {
                        decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                        decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                        if (th <= 0 && d.TienHang > 0) th = d.TienHang;
                        return d.TienHoaHong ?? Math.Round(th * (d.TyLeHoaHong ?? defaultRate) / 100m, 0);
                    });
                    // LOGIC MỚI: Đơn QR khách trả Sàn đã gồm tiền ship, Sàn trả lại tiền ship cho Shop tự giao: Sàn nợ trả Shop = subQrGmv - subQrCommission
                    decimal subQrShopThucNhan = Math.Max(0, subQrGmv - subQrCommission);
                    decimal subQrDaKhaDung = subQr.Where(d => d.TrangThaiQuyetToan == "DaQuyetToan").Sum(d =>
                    {
                        decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                        decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                        if (th <= 0 && d.TienHang > 0) th = d.TienHang;
                        decimal comm = d.TienHoaHong ?? Math.Round(th * (d.TyLeHoaHong ?? defaultRate) / 100m, 0);
                        return Math.Max(0, gmv - comm);
                    });
                    decimal subQrDangChoBaoHanh = Math.Max(0, subQrShopThucNhan - subQrDaKhaDung);

                    decimal subCodGmv = subCod.Sum(d => d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0));
                    decimal subCodPhiVanChuyen = subCod.Sum(d => d.PhiVanChuyen);
                    decimal subCodTienHang = subCod.Sum(d =>
                    {
                        decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                        decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                        return th <= 0 && d.TienHang > 0 ? d.TienHang : th;
                    });
                    decimal subCodCommission = subCod.Sum(d =>
                    {
                        decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                        decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                        if (th <= 0 && d.TienHang > 0) th = d.TienHang;
                        return d.TienHoaHong ?? Math.Round(th * (d.TyLeHoaHong ?? defaultRate) / 100m, 0);
                    });
                    decimal subCodShopThucNhan = Math.Max(0, subCodTienHang - subCodCommission);
                    decimal subCodDaKhaDung = subCod.Where(d => d.TrangThaiQuyetToan == "DaQuyetToan").Sum(d =>
                    {
                        if (d.SoTienQuyetToan.HasValue) return d.SoTienQuyetToan.Value;
                        decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                        decimal th = Math.Max(0, gmv - d.PhiVanChuyen);
                        if (th <= 0 && d.TienHang > 0) th = d.TienHang;
                        decimal comm = d.TienHoaHong ?? Math.Round(th * (d.TyLeHoaHong ?? defaultRate) / 100m, 0);
                        return Math.Max(0, th - comm);
                    });
                    decimal subCodDangChoBaoHanh = Math.Max(0, subCodShopThucNhan - subCodDaKhaDung);

                    decimal subTotalGmv = subQrGmv + subCodGmv;
                    decimal subTotalCommExpected = subQrCommission + subCodCommission;
                    decimal subCommSettled = subQrDaKhaDung > 0 || subCodDaKhaDung > 0 ? subTotalCommExpected : 0;
                    decimal subNetClearing = subQrShopThucNhan - subCodCommission;

                    return new
                    {
                        grossGmv = subTotalGmv,
                        qrPayment = new
                        {
                            soDon = subQr.Count,
                            tongTien = subQrGmv,
                            phiVanChuyen = subQrPhiVanChuyen,
                            tienHang = subQrTienHang,
                            sanDangGiu = subQrGmv,
                            hoaHongSan = subQrCommission,
                            shopThucNhan = subQrShopThucNhan,
                            daKhaDung = subQrDaKhaDung,
                            dangChoBaoHanh = subQrDangChoBaoHanh
                        },
                        codPayment = new
                        {
                            soDon = subCod.Count,
                            tongTien = subCodGmv,
                            phiVanChuyen = subCodPhiVanChuyen,
                            tienHang = subCodTienHang,
                            shopDangGiu = subCodGmv,
                            tienGocShop = subCodTienHang,
                            congNoHoaHongSan = subCodCommission,
                            shopThucNhan = subCodShopThucNhan,
                            daKhaDung = subCodDaKhaDung,
                            dangChoBaoHanh = subCodDangChoBaoHanh
                        },
                        phanTachHoaHong = new
                        {
                            tyLeHoaHong = defaultRate,
                            tongHoaHongDuKien = subTotalCommExpected,
                            hoaHongDaKhauTru = subCommSettled,
                            hoaHongDangChoBaoHanh = Math.Max(0, subTotalCommExpected - subCommSettled),
                            thucNhanKhaDung = subNetClearing,
                            thucNhanDangCho = 0m
                        },
                        doiSoatCongNo = new
                        {
                            sanNoShop = subQrShopThucNhan,
                            shopNoSan = subCodCommission,
                            canTruRong = subNetClearing,
                            ghiChu = $"Cấn trừ công nợ ròng theo mức hoa hồng {defaultRate}% của kỳ này."
                        },
                        danhSachDonDangBaoHanh = orderSubset
                            .Where(IsOrderInWarranty)
                            .OrderBy(d => d.NgayGiaoHang ?? d.NgayCapNhat ?? d.NgayDat)
                            .Select(d =>
                            {
                                var completedTime = d.NgayGiaoHang ?? d.NgayCapNhat ?? d.NgayDat;
                                var expiry = completedTime.AddDays(3);
                                var remaining = expiry - now;
                                var hoursLeft = Math.Max(0, (int)remaining.TotalHours);
                                var minutesLeft = Math.Max(0, remaining.Minutes);
                                string conLaiText = remaining.TotalDays >= 1
                                    ? $"{(int)remaining.TotalDays} ngày {remaining.Hours} giờ"
                                    : $"{hoursLeft} giờ {minutesLeft} phút";

                                decimal orderGmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                                decimal shipFee = d.PhiVanChuyen;
                                decimal tienHang = Math.Max(0, orderGmv - shipFee);
                                if (tienHang <= 0 && d.TienHang > 0) tienHang = d.TienHang;

                                decimal comm = d.TienHoaHong ?? Math.Round(tienHang * (d.TyLeHoaHong ?? defaultRate) / 100m, 0);
                                bool isQrSub = IsQrPayment(d.PhuongThucThanhToan);
                                decimal net = isQrSub ? Math.Max(0, orderGmv - comm) : Math.Max(0, tienHang - comm);

                                return new
                                {
                                    donHangId = d.DonHangId,
                                    tenNguoiNhan = d.TenNguoiNhan,
                                    tongTien = orderGmv,
                                    tienHang = tienHang,
                                    phiVanChuyen = shipFee,
                                    tienGiam = d.TienGiam,
                                    giaTriDon = orderGmv,
                                    hoaHong = comm,
                                    tyLeHoaHong = d.TyLeHoaHong ?? defaultRate,
                                    kyHoaHongId = FindPeriodForOrder(d)?.KyHoaHongId ?? d.KyHoaHongId,
                                    thucNhan = net,
                                    phuongThucThanhToan = d.PhuongThucThanhToan,
                                    isQr = IsQrPayment(d.PhuongThucThanhToan),
                                    ngayHoanThanh = completedTime,
                                    ngayHetHanBaoHanh = expiry,
                                    soGioConLai = hoursLeft,
                                    conLaiText,
                                    trangThai = d.TrangThaiQuyetToan == "DangChoBaoHanh" ? "DangChoBaoHanh" : "DangBaoHanh"
                                };
                            })
                            .ToList()
                    };
                }

                // Xây dựng danh sách các Kỳ Hoa Hồng dành cho Shop
                var activeOngoing = allPeriods.LastOrDefault(k => k.TrangThai == "DangApDung" || k.NgayKetThuc == null) ?? allPeriods.LastOrDefault();
                var periodList = new List<object>();

                // Danh sách các đơn đang trong thời gian bảo hành 3 ngày (Ký quỹ Escrow)
                var escrowList = completedOrders
                    .Where(IsOrderInWarranty)
                    .OrderBy(d => d.NgayGiaoHang ?? d.NgayCapNhat ?? d.NgayDat)
                    .Select(d =>
                    {
                        var completedTime = d.NgayGiaoHang ?? d.NgayCapNhat ?? d.NgayDat;
                        var expiry = completedTime.AddDays(3);
                        var remaining = expiry - now;
                        var hoursLeft = Math.Max(0, (int)remaining.TotalHours);
                        var minutesLeft = Math.Max(0, remaining.Minutes);
                        string conLaiText = remaining.TotalDays >= 1
                            ? $"{(int)remaining.TotalDays} ngày {remaining.Hours} giờ"
                            : $"{hoursLeft} giờ {minutesLeft} phút";

                        decimal orderGmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                        decimal shipFee = d.PhiVanChuyen;
                        decimal tienHang = Math.Max(0, orderGmv - shipFee);
                        if (tienHang <= 0 && d.TienHang > 0) tienHang = d.TienHang;

                        var matchedPeriod = FindPeriodForOrder(d);
                        decimal orderCommRate = d.TyLeHoaHong ?? matchedPeriod?.TyLeHoaHong ?? commissionPercent;
                        decimal comm = d.TienHoaHong ?? Math.Round(tienHang * orderCommRate / 100m, 0);
                        bool isQrEscrow = IsQrPayment(d.PhuongThucThanhToan);
                        decimal net = isQrEscrow ? Math.Max(0, orderGmv - comm) : Math.Max(0, tienHang - comm);

                        return new
                        {
                            donHangId = d.DonHangId,
                            tenNguoiNhan = d.TenNguoiNhan,
                            tongTien = orderGmv,
                            tienHang = tienHang,
                            phiVanChuyen = shipFee,
                            tienGiam = d.TienGiam,
                            giaTriDon = orderGmv,
                            hoaHong = comm,
                            tyLeHoaHong = orderCommRate,
                            kyHoaHongId = matchedPeriod?.KyHoaHongId ?? d.KyHoaHongId,
                            tenKy = matchedPeriod?.TenKy,
                            thucNhan = net,
                            phuongThucThanhToan = d.PhuongThucThanhToan,
                            isQr = IsQrPayment(d.PhuongThucThanhToan),
                            ngayHoanThanh = completedTime,
                            ngayHetHanBaoHanh = expiry,
                            soGioConLai = hoursLeft,
                            conLaiText,
                            trangThai = d.TrangThaiQuyetToan == "DangChoBaoHanh" ? "DangChoBaoHanh" : "DangBaoHanh"
                        };
                    })
                    .ToList();

                // Tab 1: Tổng hợp toàn bộ các kỳ
                var dongTienTongQuan = new
                {
                    grossGmv = totalCompletedGmv,
                    qrPayment = new
                    {
                        soDon = qrOrders.Count,
                        tongTien = qrGmv,
                        phiVanChuyen = qrPhiVanChuyen,
                        tienHang = qrTienHang,
                        sanDangGiu = qrGmv,
                        hoaHongSan = qrCommission,
                        shopThucNhan = qrShopThucNhan,
                        daKhaDung = qrDaKhaDung,
                        dangChoBaoHanh = qrDangChoBaoHanh
                    },
                    codPayment = new
                    {
                        soDon = codOrders.Count,
                        tongTien = codGmv,
                        phiVanChuyen = codPhiVanChuyen,
                        tienHang = codTienHang,
                        shopDangGiu = codGmv,
                        tienGocShop = codTienHang,
                        congNoHoaHongSan = codCommission,
                        shopThucNhan = codShopThucNhan,
                        daKhaDung = codDaKhaDung,
                        dangChoBaoHanh = codDangChoBaoHanh
                    },
                    phanTachHoaHong = new
                    {
                        tyLeHoaHong = commissionPercent,
                        tongHoaHongDuKien = totalCommissionExpected,
                        hoaHongDaKhauTru = commissionSettled,
                        hoaHongDangChoBaoHanh = commissionPendingEscrow,
                        thucNhanKhaDung = wallet.SoDuKhaDung,
                        thucNhanDangCho = wallet.SoDuDangCho
                    },
                    doiSoatCongNo = new
                    {
                        sanNoShop = qrShopThucNhan,
                        shopNoSan = codCommission,
                        canTruRong = netClearingBalance,
                        ghiChu = "Sàn tự động cấn trừ hoa hồng của các đơn COD vào số dư thanh toán chuyển khoản QR của Shop."
                    },
                    danhSachDonDangBaoHanh = escrowList
                };

                periodList.Add(new
                {
                    id = "all",
                    kyHoaHongId = "all",
                    tenKy = "Tất cả các kỳ",
                    tyLeHoaHong = (decimal?)null,
                    ngayBatDau = allPeriods.FirstOrDefault()?.NgayBatDau,
                    ngayKetThuc = (DateTime?)null,
                    trangThai = "TatCa",
                    isDangApDung = false,
                    orderCount = completedOrders.Count,
                    dongTien = dongTienTongQuan
                });

                // Gom các kỳ có đơn hoặc đang là kỳ hiện hành
                foreach (var p in allPeriods)
                {
                    var pOrders = completedOrders.Where(o => FindPeriodForOrder(o)?.KyHoaHongId == p.KyHoaHongId).ToList();
                    bool isCurrent = (activeOngoing != null && p.KyHoaHongId == activeOngoing.KyHoaHongId);

                    // Bỏ qua các kỳ test cũ 0 đơn đã đóng
                    if (pOrders.Count == 0 && !isCurrent) continue;

                    var pDongTien = ComputeDongTienForOrders(pOrders, p.TyLeHoaHong);
                    periodList.Add(new
                    {
                        id = p.KyHoaHongId.ToString(),
                        kyHoaHongId = p.KyHoaHongId,
                        tenKy = p.TenKy,
                        tyLeHoaHong = p.TyLeHoaHong,
                        ngayBatDau = p.NgayBatDau,
                        ngayKetThuc = p.NgayKetThuc,
                        trangThai = p.TrangThai,
                        isDangApDung = isCurrent,
                        ghiChu = p.GhiChu,
                        orderCount = pOrders.Count,
                        dongTien = pDongTien
                    });
                }

                // Xác định công nợ âm nếu có: Shop chỉ nợ sàn khi số dư thực tế bị ÂM
                bool isDebt = wallet.SoDuKhaDung < 0;
                decimal debtAmount = isDebt ? Math.Abs(wallet.SoDuKhaDung) : 0;

                // Lấy thông tin tài khoản ngân hàng của Sàn để Shop nộp tiền hoa hồng
                string adminBank = "MB Bank (Quân Đội)";
                string adminAccNo = "0988888888";
                string adminAccName = "NGUYEN HOANG HOAI";
                string adminBin = "970422";

                try
                {
                    var conn = _context.Database.GetDbConnection();
                    if (conn.State != System.Data.ConnectionState.Open) await conn.OpenAsync();
                    using var cmd = conn.CreateCommand();
                    cmd.CommandText = "SELECT TOP 1 NganHangHoacVi, SoTaiKhoan, TenChuTaiKhoan, BankBin, TenPhuongThuc FROM CauHinhThanhToan WHERE TrangThai = 1 AND SoTaiKhoan IS NOT NULL AND LEN(SoTaiKhoan) > 0 ORDER BY CauHinhThanhToanId;";
                    using var reader = await cmd.ExecuteReaderAsync();
                    if (await reader.ReadAsync())
                    {
                        var nh = reader["NganHangHoacVi"]?.ToString();
                        var tp = reader["TenPhuongThuc"]?.ToString();
                        var stk = reader["SoTaiKhoan"]?.ToString();
                        var ten = reader["TenChuTaiKhoan"]?.ToString();
                        var bin = reader["BankBin"]?.ToString();
                        if (!string.IsNullOrWhiteSpace(stk))
                        {
                            adminBank = !string.IsNullOrWhiteSpace(nh) ? nh : (tp ?? adminBank);
                            adminAccNo = stk;
                            if (!string.IsNullOrWhiteSpace(ten)) adminAccName = ten;
                            if (!string.IsNullOrWhiteSpace(bin)) adminBin = bin;
                        }
                    }
                }
                catch { }

                var adminBankInfo = new
                {
                    nganHang = adminBank,
                    soTaiKhoan = adminAccNo,
                    tenChuTaiKhoan = adminAccName,
                    bankBin = adminBin
                };

                var result = new
                {
                    cuaHangId = shop.CuaHangId,
                    tenCuaHang = shop.TenCuaHang,
                    soDuKhaDung = Math.Max(0, wallet.SoDuKhaDung), // Số dư khả dụng sẵn sàng rút (chặn về 0 khi âm)
                    soDuThucTe = wallet.SoDuKhaDung, // Số dư thực tế trong ví (âm khi nợ hoa hồng)
                    isDebt = isDebt,
                    congNoSan = debtAmount,
                    maxNegativeDebtLimit = 200000m,
                    isCodLocked = wallet.SoDuKhaDung < -200000m,
                    adminBankInfo = adminBankInfo,
                    soDuDangCho = wallet.SoDuDangCho,
                    tongDoanhThu = Math.Max(0, netClearingBalance), // Sàn chuyển khoản thực tế sau cấn trừ hoa hồng COD
                    sanChuyenKhoan = Math.Max(0, netClearingBalance), // Sàn chuyển khoản thực tế (khớp 100% với Cân đối công nợ ròng)
                    tongDoanhThuNhanSan = Math.Max(0, netClearingBalance),
                    tongDoanhThuTatCaDon = qrShopThucNhan + codShopThucNhan, // Tổng doanh thu bán sách tất cả các đơn
                    tienMatCod = codTienHang, // Tiền bán sách COD Shop tự giữ (đã thu tiền mặt từ khách)
                    ngayCapNhat = wallet.NgayCapNhat,
                    hoaHongSanPercent = commissionPercent,
                    thongTinNganHang = new
                    {
                        nganHang = shop.NganHang,
                        soTaiKhoan = shop.SoTaiKhoan,
                        tenChuTaiKhoan = shop.TenChuTaiKhoan
                    },
                    thongKe = new
                    {
                        totalOrders = allOrders.Count,
                        pendingOrders = pendingOrders.Count,
                        completedOrders = completedOrders.Count,
                        escrowOrdersCount = escrowList.Count
                    },
                    danhSachDonDangBaoHanh = escrowList,
                    escrowList = escrowList,
                    dongTienTongQuan = dongTienTongQuan,
                    periods = periodList,
                    currentPeriodId = activeOngoing?.KyHoaHongId.ToString() ?? "1"
                };

                return Ok(ApiResponse<object>.Ok(result, "Lấy thông tin ví và tổng quan dòng tiền thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 16b. POST: api/seller/wallet/instant-release/{orderId} (Xác nhận đối soát sớm - Giải phóng ký quỹ để rút ngay)
        // ==============================================================
        [HttpPost("wallet/instant-release/{orderId:int}")]
        public async Task<IActionResult> InstantReleaseEscrow(int orderId)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var (success, message) = await _walletService.InstantReleaseOrderEscrowAsync(shop!.CuaHangId, orderId);
                if (!success)
                {
                    return BadRequest(ApiResponse<object>.Fail(message));
                }

                return Ok(ApiResponse<object>.Ok(new { orderId }, message));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 16c. POST: api/seller/wallet/recalculate (Đồng bộ và tính toán lại ví)
        // ==============================================================
        [HttpPost("wallet/recalculate")]
        public async Task<IActionResult> RecalculateWallet()
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                await _walletService.RecalculateShopWalletAsync(shop!.CuaHangId);
                return Ok(ApiResponse<object>.Ok(null, "Đã đồng bộ và tính toán lại ví thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 17. GET: api/seller/wallet/transactions (Lịch sử biến động số dư ví)
        // ==============================================================
        [HttpGet("wallet/transactions")]
        public async Task<IActionResult> GetWalletTransactions(
            [FromQuery] string? type = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 50)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                // Tự động kiểm tra giải phóng ký quỹ các đơn qua 3 ngày và tính toán lại số dư
                await _walletService.ProcessEscrowMaturityAsync(shop!.CuaHangId);
                await _walletService.RecalculateShopWalletAsync(shop.CuaHangId);

                var query = _context.LichSuGiaoDichs
                    .Where(x => x.CuaHangId == shop!.CuaHangId)
                    .AsNoTracking();

                if (!string.IsNullOrWhiteSpace(type) && type != "all")
                {
                    query = query.Where(x => x.LoaiGiaoDich == type);
                }

                var totalCount = await query.CountAsync();

                var items = await query
                    .OrderByDescending(x => x.NgayTao)
                    .Skip((page - 1) * pageSize)
                    .Take(pageSize)
                    .Select(x => new
                    {
                        x.GiaoDichId,
                        x.CuaHangId,
                        x.LoaiGiaoDich,
                        x.SoTien,
                        x.SoDuSauGiaoDich,
                        x.SoDuDongBang,
                        x.DonHangId,
                        x.TrangThai,
                        x.ThongTinNganHang,
                        x.GhiChu,
                        x.NgayTao
                    })
                    .ToListAsync();

                var orderIds = items.Where(x => x.DonHangId.HasValue).Select(x => x.DonHangId!.Value).Distinct().ToList();
                var orderPeriods = await _context.DonHangs
                    .Where(d => orderIds.Contains(d.DonHangId))
                    .Select(d => new { d.DonHangId, d.KyHoaHongId, d.TyLeHoaHong })
                    .ToDictionaryAsync(d => d.DonHangId);

                var enrichedItems = items.Select(x => new
                {
                    x.GiaoDichId,
                    x.CuaHangId,
                    x.LoaiGiaoDich,
                    x.SoTien,
                    x.SoDuSauGiaoDich,
                    x.SoDuDongBang,
                    x.DonHangId,
                    x.TrangThai,
                    x.ThongTinNganHang,
                    x.GhiChu,
                    x.NgayTao,
                    kyHoaHongId = x.DonHangId.HasValue && orderPeriods.ContainsKey(x.DonHangId.Value) ? orderPeriods[x.DonHangId.Value].KyHoaHongId : (int?)null,
                    tyLeHoaHong = x.DonHangId.HasValue && orderPeriods.ContainsKey(x.DonHangId.Value) ? orderPeriods[x.DonHangId.Value].TyLeHoaHong : (decimal?)null
                }).ToList();

                return Ok(ApiResponse<object>.Ok(new
                {
                    items = enrichedItems,
                    totalCount,
                    page,
                    pageSize,
                    totalPages = (int)Math.Ceiling((double)totalCount / pageSize)
                }, "Lấy lịch sử giao dịch thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 18. POST: api/seller/wallet/payout (Yêu cầu rút tiền về tài khoản ngân hàng)
        // ==============================================================
        [HttpPost("wallet/payout")]
        public async Task<IActionResult> RequestPayout([FromBody] RequestPayoutDto model)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                if (model == null || model.SoTien <= 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập số tiền muốn rút hợp lệ."));
                }

                // Lấy thông tin tài khoản ngân hàng: ưu tiên từ model, nếu không có thì lấy từ shop
                var bank = !string.IsNullOrWhiteSpace(model.NganHang) ? model.NganHang : shop!.NganHang;
                var accountNo = !string.IsNullOrWhiteSpace(model.SoTaiKhoan) ? model.SoTaiKhoan : shop!.SoTaiKhoan;
                var accountName = !string.IsNullOrWhiteSpace(model.TenChuTaiKhoan) ? model.TenChuTaiKhoan : shop!.TenChuTaiKhoan;

                if (string.IsNullOrWhiteSpace(bank) || string.IsNullOrWhiteSpace(accountNo) || string.IsNullOrWhiteSpace(accountName))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng bổ sung đầy đủ thông tin Ngân hàng, Số tài khoản và Tên chủ tài khoản nhận tiền."));
                }

                var (success, message, transaction) = await _walletService.RequestPayoutAsync(
                    shop!.CuaHangId, model.SoTien, bank, accountNo, accountName, model.GhiChu);

                if (!success)
                {
                    return BadRequest(ApiResponse<object>.Fail(message));
                }

                return Ok(ApiResponse<object>.Ok(transaction, message));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 18b. POST: api/seller/wallet/deposit (Gửi yêu cầu nộp tiền hoa hồng / thanh toán công nợ sàn)
        // ==============================================================
        [HttpPost("wallet/deposit")]
        public async Task<IActionResult> RequestDeposit([FromBody] RequestDepositDto model)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                if (model == null || model.SoTien <= 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập số tiền nộp hợp lệ."));
                }

                var (success, message, transaction) = await _walletService.RequestDepositAsync(
                    shop!.CuaHangId, model.SoTien, model.GhiChu);

                if (!success)
                {
                    return BadRequest(ApiResponse<object>.Fail(message));
                }

                return Ok(ApiResponse<object>.Ok(transaction, message));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 19. PUT: api/seller/wallet/bank (Cập nhật thông tin ngân hàng nhận tiền)
        // ==============================================================
        [HttpPut("wallet/bank")]
        public async Task<IActionResult> UpdateBankInfo([FromBody] UpdateBankInfoDto model)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                if (string.IsNullOrWhiteSpace(model.NganHang) || string.IsNullOrWhiteSpace(model.SoTaiKhoan) || string.IsNullOrWhiteSpace(model.TenChuTaiKhoan))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập đầy đủ thông tin Tên ngân hàng, Số tài khoản và Tên chủ tài khoản."));
                }

                shop!.NganHang = model.NganHang.Trim();
                shop.SoTaiKhoan = model.SoTaiKhoan.Trim();
                shop.TenChuTaiKhoan = model.TenChuTaiKhoan.Trim().ToUpper();
                shop.NgayCapNhat = DateTime.Now;

                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(new
                {
                    nganHang = shop.NganHang,
                    soTaiKhoan = shop.SoTaiKhoan,
                    tenChuTaiKhoan = shop.TenChuTaiKhoan
                }, "Cập nhật tài khoản ngân hàng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 20. GET: api/seller/returns (Lấy danh sách yêu cầu đổi trả của Shop)
        // ==============================================================
        [HttpGet("returns")]
        public async Task<IActionResult> GetSellerReturns()
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var list = await (from r in _context.DoiTras
                                  join o in _context.DonHangs on r.DonHangId equals o.DonHangId
                                  join ct in _context.ChiTietDonHangs on r.ChiTietDonHangId equals ct.ChiTietDonHangId into ctGroup
                                  from ct in ctGroup.DefaultIfEmpty()
                                  join u in _context.NguoiDungs on r.NguoiDungId equals u.NguoiDungId into uGroup
                                  from u in uGroup.DefaultIfEmpty()
                                  where o.CuaHangId == shop!.CuaHangId
                                  orderby r.NgayTao descending
                                  select new
                                  {
                                      r.DoiTraId,
                                      r.DonHangId,
                                      r.ChiTietDonHangId,
                                      SanPhamId = ct != null ? ct.SanPhamId : 0,
                                      TenSanPham = ct != null ? ct.TenSanPham : "Ấn phẩm theo đơn",
                                      TenBienThe = ct != null ? ct.TenBienThe : null,
                                      DonGia = ct != null ? ct.DonGia : 0,
                                      SoLuong = ct != null ? ct.SoLuong : 1,
                                      ThanhTien = ct != null ? ct.ThanhTien : o.TongTien,
                                      TongTienDonHang = o.TongTien,
                                      PhiVanChuyen = o.PhiVanChuyen,
                                      PhuongThucThanhToan = o.PhuongThucThanhToan,
                                      TrangThaiThanhToan = o.TrangThaiThanhToan,
                                      r.LyDo,
                                      r.MoTa,
                                      r.AnhMinhChung,
                                      r.TrangThai,
                                      r.PhanHoiNguoiBan,
                                      r.PhanHoiAdmin,
                                      r.NganHangHoanTien,
                                      r.SoTaiKhoanHoanTien,
                                      r.TenChuTaiKhoanHoanTien,
                                      r.NgayTao,
                                      r.NgayCapNhat,
                                      TenKhachHang = u != null ? u.HoTen : o.TenNguoiNhan,
                                      SoDienThoaiKhachHang = u != null ? u.SoDienThoai : o.SoDienThoaiNhan
                                  }).ToListAsync();

                return Ok(ApiResponse<object>.Ok(list, "Lấy danh sách yêu cầu đổi trả của shop thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 21. PUT: api/seller/returns/{id}/respond (Seller phản hồi đổi trả: Chấp nhận hoặc Từ chối)
        // ==============================================================
        [HttpPut("returns/{id}/respond")]
        public async Task<IActionResult> RespondReturn(int id, [FromBody] SellerReturnResponseDto model)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var returnReq = await _context.DoiTras.FindAsync(id);
                if (returnReq == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy yêu cầu đổi trả"));
                }

                var order = await _context.DonHangs.FindAsync(returnReq.DonHangId);
                if (order == null || order.CuaHangId != shop!.CuaHangId)
                {
                    return BadRequest(ApiResponse<object>.Fail("Yêu cầu đổi trả này không thuộc quyền quản lý của gian hàng bạn."));
                }

                if (string.IsNullOrWhiteSpace(model.PhanHoi))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập nội dung phản hồi gửi tới người mua / Ban Quản Trị."));
                }

                bool isAccept = string.Equals(model.Action, "ChapNhan", StringComparison.OrdinalIgnoreCase) ||
                                string.Equals(model.Action, "accept", StringComparison.OrdinalIgnoreCase);

                returnReq.PhanHoiNguoiBan = model.PhanHoi.Trim();
                returnReq.NgayCapNhat = DateTime.Now;

                if (isAccept)
                {
                    // Người bán đồng ý nhận lại sách
                    returnReq.TrangThai = "NguoiBanChapNhan";

                    _context.LichSuDonHangs.Add(new LichSuDonHang
                    {
                        DonHangId = order.DonHangId,
                        TrangThai = "YeuCauDoiTra",
                        GhiChu = $"Người bán đã chấp nhận yêu cầu đổi trả: {model.PhanHoi.Trim()}",
                        ThoiGianCapNhat = DateTime.Now
                    });

                    // Thông báo cho Người Mua kèm thông tin kho của Shop để gửi sách
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = returnReq.NguoiDungId,
                        TieuDe = $"Shop đã chấp nhận yêu cầu đổi trả đơn #{order.DonHangId}",
                        NoiDung = $"Shop '{shop.TenCuaHang}' đã đồng ý yêu cầu đổi trả: '{model.PhanHoi.Trim()}'. Vui lòng đóng gói và gửi trả sách về địa chỉ Shop: {shop.DiaChi} (SĐT: {shop.SoDienThoai}). Ban Quản Trị sẽ chuyển khoản hoàn tiền sau khi Shop tiếp nhận lại sách.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnReq.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });

                    // Gửi thông tin tài khoản ngân hàng của Người Mua đến Ban Quản Trị Sàn (Admin)
                    string bankInfo = !string.IsNullOrWhiteSpace(returnReq.SoTaiKhoanHoanTien)
                        ? $"{returnReq.NganHangHoanTien} - {returnReq.SoTaiKhoanHoanTien} ({returnReq.TenChuTaiKhoanHoanTien})"
                        : "Khách hàng chưa cập nhật STK";

                    decimal returnShipFee = order.PhiVanChuyen > 0 ? order.PhiVanChuyen : 18000m;
                    bool isQrOrder = Bookora.Services.WalletService.IsQrPaymentMethod(order.PhuongThucThanhToan);
                    decimal tienHangEst = Math.Max(0, order.TongTien - order.PhiVanChuyen);
                    if (tienHangEst <= 0 && order.TienHang > 0) tienHangEst = order.TienHang;
                    decimal commRateEst = order.TyLeHoaHong ?? await _walletService.GetCurrentCommissionRateAsync();
                    decimal commEst = order.TienHoaHong ?? Math.Round(tienHangEst * commRateEst / 100m, 0);
                    decimal netPayoutEst = Math.Max(0, order.TongTien - commEst);
                    decimal totalRefundEstimate = !isQrOrder ? (order.TongTien + returnShipFee) : order.TongTien;
                    string walletDeductEstimate = !isQrOrder
                        ? $"Số dư ví Shop sẽ thu hồi {order.TongTien:N0}đ COD + trừ {returnShipFee:N0}đ ship hoàn và hoàn lại hoa hồng {commEst:N0}đ."
                        : $"Ví Shop sẽ thu hồi {netPayoutEst:N0}đ thực nhận QR (từ Số Dư Đóng Băng nếu trong hạn 3 ngày, hoặc Khả Dụng nếu đã giải ngân; miễn hoa hồng {commEst:N0}đ) + trừ {returnShipFee:N0}đ ship hoàn.";

                    var admins = await _context.NguoiDungs.Where(u => u.VaiTro == "Admin" || u.VaiTro == "QuanTriVien").ToListAsync();
                    foreach (var adm in admins)
                    {
                        _context.ThongBaos.Add(new ThongBao
                        {
                            NguoiDungId = adm.NguoiDungId,
                            TieuDe = $"Đổi trả đơn #{order.DonHangId}: Shop đã đồng ý - Tiếp nhận thông tin STK khách",
                            NoiDung = $"Shop '{shop.TenCuaHang}' đã đồng ý yêu cầu đổi trả đơn #{order.DonHangId}. Thông tin STK người mua nhận hoàn tiền: [{bankInfo}]. Dự kiến số tiền Admin cần chuyển khoản hoàn cho người mua sau khi Shop nhận sách: {totalRefundEstimate:N0}đ. {walletDeductEstimate}",
                            LoaiThongBao = "DoiTra",
                            MaThamChieu = returnReq.DoiTraId,
                            DaDoc = false,
                            NgayTao = DateTime.Now
                        });
                    }
                }
                else
                {
                    // Người bán từ chối -> Chuyển thành Tranh chấp lên Ban Quản Trị làm trọng tài
                    returnReq.TrangThai = "NguoiBanTuChoi";

                    _context.LichSuDonHangs.Add(new LichSuDonHang
                    {
                        DonHangId = order.DonHangId,
                        TrangThai = "YeuCauDoiTra",
                        GhiChu = $"Người bán từ chối yêu cầu đổi trả: {model.PhanHoi.Trim()} (Chuyển Admin phân xử)",
                        ThoiGianCapNhat = DateTime.Now
                    });

                    // Thông báo cho Người Mua
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = returnReq.NguoiDungId,
                        TieuDe = $"Shop phản hồi từ chối đổi trả đơn #{order.DonHangId}",
                        NoiDung = $"Shop '{shop.TenCuaHang}' đã từ chối yêu cầu đổi trả: '{model.PhanHoi.Trim()}'. Vấn đề đã được tự động chuyển lên Ban Quản Trị Bookora để làm trọng tài phân xử bảo vệ quyền lợi của bạn.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnReq.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });

                    // Thông báo cho Admin để làm trọng tài
                    var admin = await _context.NguoiDungs.FirstOrDefaultAsync(u => u.VaiTro == "Admin" || u.VaiTro == "QuanTriVien");
                    if (admin != null)
                    {
                        _context.ThongBaos.Add(new ThongBao
                        {
                            NguoiDungId = admin.NguoiDungId,
                            TieuDe = $"Tranh chấp đổi trả đơn #{order.DonHangId} cần phân xử",
                            NoiDung = $"Shop '{shop.TenCuaHang}' đã từ chối yêu cầu đổi trả của khách hàng với lý do: '{model.PhanHoi.Trim()}'. Vui lòng kiểm tra bằng chứng và ban hành phán quyết trọng tài.",
                            LoaiThongBao = "DoiTra",
                            MaThamChieu = returnReq.DoiTraId,
                            DaDoc = false,
                            NgayTao = DateTime.Now
                        });
                    }
                }

                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(returnReq, isAccept 
                    ? "Đã chấp nhận yêu cầu đổi trả! Hướng dẫn gửi hàng đã được gửi tới người mua."
                    : "Đã gửi phản hồi từ chối. Hồ sơ tranh chấp đã được chuyển lên Ban Quản Trị sàn phân xử."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 21b. PUT: api/seller/returns/{id}/confirm-received (Seller xác nhận đã nhận lại sách và gửi yêu cầu hoàn tiền lên Sàn)
        // ==============================================================
        [HttpPut("returns/{id:int}/confirm-received")]
        public async Task<IActionResult> ConfirmReturnReceived(int id, [FromBody] SellerConfirmReturnDto? model)
        {
            try
            {
                var (shop, error) = await GetCurrentSellerShopAsync();
                if (error != null) return error;

                var returnReq = await _context.DoiTras.FindAsync(id);
                if (returnReq == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy yêu cầu đổi trả này."));
                }

                var order = await _context.DonHangs.FindAsync(returnReq.DonHangId);
                if (order == null || order.CuaHangId != shop!.CuaHangId)
                {
                    return BadRequest(ApiResponse<object>.Fail("Yêu cầu đổi trả này không thuộc quyền quản lý của gian hàng bạn."));
                }

                string note = model?.GhiChu?.Trim() ?? "Shop đã tiếp nhận sách hoàn về kho, tình trạng đúng cam kết và đề nghị Sàn duyệt chuyển tiền hoàn 100% cho khách.";

                // THEO YÊU CẦU: SÀN CHỊU TRÁCH NHIỆM HOÀN TIỀN CHO KHÁCH, KHÔNG PHẢI SHOP TỰ HOÀN TIỀN
                // Khi Shop tiếp nhận và xác nhận đã nhận lại sách hoàn về kho:
                // Cập nhật trạng thái đổi trả sang 'DaNhanHang', thông báo cho Ban Quản Trị Sàn để duyệt lệnh hoàn tiền 100%
                returnReq.TrangThai = "DaNhanHang";
                returnReq.PhanHoiNguoiBan = string.IsNullOrWhiteSpace(returnReq.PhanHoiNguoiBan)
                    ? $"[Shop xác nhận đã nhận lại sách và Đã khôi phục tồn kho: {note}]"
                    : $"{returnReq.PhanHoiNguoiBan} | [Shop xác nhận đã nhận lại sách và Đã khôi phục tồn kho: {note}]";
                returnReq.NgayCapNhat = DateTime.Now;

                // CỘNG LẠI TỒN KHO: Khi người bán xác nhận đã nhận thành công sách hoàn về kho
                var returnOrderDetails = await _context.ChiTietDonHangs
                    .Where(c => c.DonHangId == order.DonHangId)
                    .ToListAsync();
                foreach (var detail in returnOrderDetails)
                {
                    if (detail.BienTheId.HasValue && detail.BienTheId.Value > 0)
                    {
                        var bt = await _context.BienTheSanPhams.FindAsync(detail.BienTheId.Value);
                        if (bt != null)
                        {
                            bt.SoLuongTon += detail.SoLuong;
                            bt.SoLuongDaBan = Math.Max(0, bt.SoLuongDaBan - detail.SoLuong);
                        }
                    }

                    var prod = await _context.SanPhams.FindAsync(detail.SanPhamId);
                    if (prod != null)
                    {
                        prod.SoLuongTon += detail.SoLuong;
                        prod.SoLuongDaBan = Math.Max(0, prod.SoLuongDaBan - detail.SoLuong);
                    }
                }

                decimal returnShipFee = order.PhiVanChuyen > 0 ? order.PhiVanChuyen : 18000m;
                bool isQrReturn = Bookora.Services.WalletService.IsQrPaymentMethod(order.PhuongThucThanhToan);
                decimal tienHangRet = Math.Max(0, order.TongTien - order.PhiVanChuyen);
                if (tienHangRet <= 0 && order.TienHang > 0) tienHangRet = order.TienHang;
                decimal commRateRet = order.TyLeHoaHong ?? await _walletService.GetCurrentCommissionRateAsync();
                decimal commRet = order.TienHoaHong ?? Math.Round(tienHangRet * commRateRet / 100m, 0);
                decimal netPayoutRet = Math.Max(0, order.TongTien - commRet);
                decimal totalRefundToBuyer = !isQrReturn ? (order.TongTien + returnShipFee) : order.TongTien;
                string bankInfo = !string.IsNullOrWhiteSpace(returnReq.SoTaiKhoanHoanTien)
                    ? $"{returnReq.NganHangHoanTien} - {returnReq.SoTaiKhoanHoanTien} ({returnReq.TenChuTaiKhoanHoanTien})"
                    : "Chưa cập nhật STK";

                string walletBreakdown = !isQrReturn
                    ? $"Thu hồi {order.TongTien:N0}đ COD + trừ {returnShipFee:N0}đ phí ship hoàn (hoàn hoa hồng {commRet:N0}đ)"
                    : $"Thu hồi {netPayoutRet:N0}đ thực nhận QR (vào Đóng Băng nếu trong hạn 3 ngày, hoặc Khả Dụng nếu đã giải ngân; miễn hoa hồng {commRet:N0}đ) + trừ {returnShipFee:N0}đ phí ship hoàn";

                _context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = order.DonHangId,
                    TrangThai = "YeuCauDoiTra",
                    GhiChu = $"Shop ({shop.TenCuaHang}) đã xác nhận nhận lại sách hoàn về kho: {note}. Đang chuyển Ban Quản Trị Sàn duyệt chuyển khoản hoàn trả {totalRefundToBuyer:N0}đ cho người mua ({walletBreakdown}).",
                    ThoiGianCapNhat = DateTime.Now
                });

                // Thông báo cho Ban Quản Trị (Admin) để tự chuyển tiền hoàn
                var admins = await _context.NguoiDungs.Where(u => u.VaiTro == "Admin" || u.VaiTro == "QuanTriVien").ToListAsync();
                foreach (var adm in admins)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = adm.NguoiDungId,
                        TieuDe = $"Shop đã nhận sách hoàn đơn #{order.DonHangId} - Chờ Admin tự chuyển khoản hoàn tiền",
                        NoiDung = $"Shop '{shop.TenCuaHang}' đã xác nhận nhận lại sách hoàn đơn #{order.DonHangId} về kho. Mời Admin duyệt và tự chuyển khoản hoàn tiền cho người mua vào STK: {bankInfo}. Số tiền chuyển khoản hoàn người mua: {totalRefundToBuyer:N0}đ. Đối soát ví Shop: {walletBreakdown}.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnReq.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                // Thông báo cho Người Mua
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = returnReq.NguoiDungId,
                    TieuDe = $"Shop đã nhận lại sách hoàn đơn #{order.DonHangId}",
                    NoiDung = $"Shop '{shop.TenCuaHang}' đã tiếp nhận bưu kiện sách hoàn của bạn. Ban Quản Trị Bookora sẽ tự chuyển khoản hoàn trả {totalRefundToBuyer:N0}đ về tài khoản ngân hàng của bạn ({bankInfo}).",
                    LoaiThongBao = "DoiTra",
                    MaThamChieu = returnReq.DoiTraId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });

                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(null, "Đã xác nhận nhận lại sách hoàn thành công! Yêu cầu hoàn tiền đã được chuyển đến Ban Quản Trị Sàn để duyệt chuyển tiền hoàn 100% cho người mua."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class SellerConfirmReturnDto
    {
        public string? GhiChu { get; set; }
    }

    public class SellerReturnResponseDto
    {
        public string Action { get; set; } = "ChapNhan"; // ChapNhan | TuChoi
        public string PhanHoi { get; set; } = string.Empty;
    }

    public class UpdateShopVoucherDto
    {
        public int? ShopId { get; set; }
        public int? UserId { get; set; }
        public string? MaCode { get; set; }
        public string? MoTa { get; set; }
        public string? LoaiGiamGia { get; set; }
        public decimal GiaTriGiam { get; set; }
        public decimal DonHangToiThieu { get; set; }
        public decimal? GiamToiDa { get; set; }
        public int SoLuotSuDung { get; set; }
    }

    public class RegisterShopDto
    {
        public int UserId { get; set; } = 2;
        public string TenCuaHang { get; set; } = string.Empty;
        public string? MoTa { get; set; }
        public string? Logo { get; set; }
        public string? SoDienThoai { get; set; }
        public string? DiaChi { get; set; }
        public string? TinhThanh { get; set; }
        public string? QuanHuyen { get; set; }
        public string? PhuongXa { get; set; }
        public string? DiaChiChiTiet { get; set; }
    }

    public class UpdateShopDto
    {
        public int ShopId { get; set; } = 1;
        public string? TenCuaHang { get; set; }
        public string? MoTa { get; set; }
        public string? Logo { get; set; }
        public string? SoDienThoai { get; set; }
        public string? DiaChi { get; set; }
        public string? TinhThanh { get; set; }
        public string? QuanHuyen { get; set; }
        public string? PhuongXa { get; set; }
        public string? DiaChiChiTiet { get; set; }
    }

    public class BienTheDto
    {
        public int? BienTheId { get; set; }
        public string? TenNhom1 { get; set; }
        public string GiaTri1 { get; set; } = string.Empty;
        public string? TenNhom2 { get; set; }
        public string? GiaTri2 { get; set; }
        public string? SKU { get; set; }
        public string? ISBN { get; set; }
        public decimal Gia { get; set; }
        public decimal? GiaKhuyenMai { get; set; }
        public int SoLuongTon { get; set; }
        public string? HinhAnh { get; set; }
        public int? KhoiLuong { get; set; }
        public string? GhiChuTinhTrang { get; set; }
        public bool? TrangThai { get; set; } = true;
    }

    public class SellerAddProductDto
    {
        public int ShopId { get; set; }
        public int? UserId { get; set; }
        public string TenSanPham { get; set; } = string.Empty;
        public string? TacGia { get; set; }
        public string? NhaXuatBan { get; set; }
        public string? ISBN { get; set; }
        public int DanhMucId { get; set; } = 1;
        public int? SoTap { get; set; }
        public string? MoTa { get; set; }
        public decimal Gia { get; set; }
        public decimal? GiaKhuyenMai { get; set; }
        public int SoLuongTon { get; set; } = 0;
        public string? DoTuoi { get; set; }
        public string? DuongDanAnh { get; set; }
        public List<string>? HinhAnhPhu { get; set; }

        // Thông tin bán hàng của Shop (Marketplace)
        public string? TinhTrang { get; set; } = "Mới 100% nguyên seal";
        public string? GhiChuTinhTrang { get; set; }
        public string? PhienBan { get; set; } = "Bản thường";
        public int? NguongCanhBao { get; set; } = 10;

        // Phân loại hàng 2 tầng (Shopee Model)
        public string? TenNhomPhanLoai1 { get; set; }
        public string? TenNhomPhanLoai2 { get; set; }
        public List<BienTheDto>? BienThes { get; set; }

        // Thông tin vận chuyển đóng gói
        public int? ChieuDai { get; set; }
        public int? ChieuRong { get; set; }
        public int? ChieuCao { get; set; }

        // Thông tin xuất bản & phát hành
        public string? HinhThuc { get; set; }
        public string? NgonNgu { get; set; }
        public int? SoTrang { get; set; }
        public int? NamXuatBan { get; set; }
        public int? KhoiLuong { get; set; }
        public string? KichThuoc { get; set; }
        public string? TrangThai { get; set; } = "DangBan";

        [System.Text.Json.Serialization.JsonConverter(typeof(FlexibleBoolConverter))]
        public bool? TrangThaiHoatDong { get; set; }

        // Series / Bộ truyện
        public int? BoTruyenId { get; set; }
        public string? TenBoMoi { get; set; }
        public int? TongSoTap { get; set; }
    }

    public class FlexibleBoolConverter : System.Text.Json.Serialization.JsonConverter<bool?>
    {
        public override bool? Read(ref System.Text.Json.Utf8JsonReader reader, Type typeToConvert, System.Text.Json.JsonSerializerOptions options)
        {
            if (reader.TokenType == System.Text.Json.JsonTokenType.Null) return null;
            if (reader.TokenType == System.Text.Json.JsonTokenType.True) return true;
            if (reader.TokenType == System.Text.Json.JsonTokenType.False) return false;
            if (reader.TokenType == System.Text.Json.JsonTokenType.Number)
            {
                if (reader.TryGetInt32(out int i)) return i != 0;
                if (reader.TryGetInt64(out long l)) return l != 0;
                return false;
            }
            if (reader.TokenType == System.Text.Json.JsonTokenType.String)
            {
                var str = reader.GetString();
                if (bool.TryParse(str, out bool b)) return b;
                if (int.TryParse(str, out int num)) return num != 0;
                return null;
            }
            return null;
        }

        public override void Write(System.Text.Json.Utf8JsonWriter writer, bool? value, System.Text.Json.JsonSerializerOptions options)
        {
            if (value.HasValue) writer.WriteBooleanValue(value.Value);
            else writer.WriteNullValue();
        }
    }

    public class SellerUpdateProductDto
    {
        public string? TenSanPham { get; set; }
        public string? TacGia { get; set; }
        public string? NhaXuatBan { get; set; }
        public string? ISBN { get; set; }
        public int? DanhMucId { get; set; }
        public int? SoTap { get; set; }
        public string? MoTa { get; set; }
        public decimal? Gia { get; set; }
        public decimal? GiaKhuyenMai { get; set; }
        public int? SoLuongTon { get; set; }
        public string? DoTuoi { get; set; }
        public string? DuongDanAnh { get; set; }

        [System.Text.Json.Serialization.JsonConverter(typeof(FlexibleBoolConverter))]
        public bool? TrangThaiHoatDong { get; set; }

        // Thông tin bán hàng của Shop (Marketplace)
        public string? TinhTrang { get; set; }
        public string? GhiChuTinhTrang { get; set; }
        public string? PhienBan { get; set; }
        public int? NguongCanhBao { get; set; }

        // Phân loại hàng 2 tầng (Shopee Model)
        public string? TenNhomPhanLoai1 { get; set; }
        public string? TenNhomPhanLoai2 { get; set; }
        public List<BienTheDto>? BienThes { get; set; }

        // Thông tin vận chuyển đóng gói
        public int? ChieuDai { get; set; }
        public int? ChieuRong { get; set; }
        public int? ChieuCao { get; set; }

        // Thông tin xuất bản & phát hành
        public string? HinhThuc { get; set; }
        public string? NgonNgu { get; set; }
        public int? SoTrang { get; set; }
        public int? NamXuatBan { get; set; }
        public int? KhoiLuong { get; set; }
        public string? KichThuoc { get; set; }
        public string? TrangThai { get; set; }
        public int? BoTruyenId { get; set; }
        public string? TenBoMoi { get; set; }
        public int? TongSoTap { get; set; }
        public List<string>? HinhAnhPhu { get; set; }
    }

    public class UpdateDiscountDto
    {
        public decimal? GiaKhuyenMai { get; set; }
        public decimal? PhanTramGiamGia { get; set; }
        public decimal? SoTienGiam { get; set; }
        public DateTime? KhuyenMaiTuNgay { get; set; }
        public DateTime? KhuyenMaiDenNgay { get; set; }
    }

    public class UpdateOrderStatusDto
    {
        public string NewStatus { get; set; } = "DaXacNhan";
    }

    public class CreateShopVoucherDto
    {
        public int ShopId { get; set; }
        public int? UserId { get; set; }
        public string MaCode { get; set; } = string.Empty;
        public string? MoTa { get; set; }
        public string? LoaiGiamGia { get; set; } = "PhanTram";
        public decimal GiaTriGiam { get; set; }
        public decimal DonHangToiThieu { get; set; } = 100000;
        public decimal? GiamToiDa { get; set; }
        public int SoLuotSuDung { get; set; } = 100;
    }

    public class RequestPayoutDto
    {
        public decimal SoTien { get; set; }
        public string? NganHang { get; set; }
        public string? SoTaiKhoan { get; set; }
        public string? TenChuTaiKhoan { get; set; }
        public string? GhiChu { get; set; }
    }

    public class RequestDepositDto
    {
        public decimal SoTien { get; set; }
        public string? GhiChu { get; set; }
    }

    public class UpdateBankInfoDto
    {
        public string NganHang { get; set; } = string.Empty;
        public string SoTaiKhoan { get; set; } = string.Empty;
        public string TenChuTaiKhoan { get; set; } = string.Empty;
    }
}
