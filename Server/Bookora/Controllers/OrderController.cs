using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;
using Microsoft.Extensions.DependencyInjection;
using System.Security.Claims;

namespace Bookora.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/orders")]
    [Route("api/order")]
    public class OrderController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly Bookora.Services.IWalletService _walletService;
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly Bookora.Services.IVoucherFundService? _fundService;

        public OrderController(AppDbContext context, Bookora.Services.IWalletService walletService, IServiceScopeFactory scopeFactory, Bookora.Services.IVoucherFundService? fundService = null)
        {
            _context = context;
            _walletService = walletService;
            _scopeFactory = scopeFactory;
            _fundService = fundService;
        }

        // Thời điểm bắt đầu áp dụng chính sách 1 tài khoản chỉ dùng 1 mã 1 lần: 2026-11-24 18:25:00
        // Các giao dịch phát sinh trước thời điểm này được giữ nguyên.
        private static readonly DateTime VOUCHER_POLICY_CUTOFF_DATE = new DateTime(2026, 11, 24, 18, 25, 0);

        private int? GetCurrentUserId()
        {
            var claim = User.FindFirst("userId")?.Value 
                ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst("sub")?.Value;
            if (int.TryParse(claim, out var uid) && uid > 0) return uid;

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
                            var c = jwt.Claims.FirstOrDefault(x => x.Type == "userId" || x.Type == "sub" || x.Type == ClaimTypes.NameIdentifier);
                            if (c != null && int.TryParse(c.Value, out var jwtId) && jwtId > 0) return jwtId;
                        }
                    }
                    catch { }
                }
            }
            return null;
        }

        private bool IsCurrentUserAdmin()
        {
            if (User.IsInRole("Admin") || User.IsInRole("QuanTriVien")) return true;
            var roleClaim = User.FindFirst(ClaimTypes.Role)?.Value 
                ?? User.FindFirst("role")?.Value 
                ?? User.FindFirst("vaiTro")?.Value;
            if (string.Equals(roleClaim, "Admin", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(roleClaim, "QuanTriVien", StringComparison.OrdinalIgnoreCase))
                return true;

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
                            var r = jwt.Claims.FirstOrDefault(x => x.Type == ClaimTypes.Role || x.Type == "role" || x.Type == "vaiTro")?.Value;
                            if (string.Equals(r, "Admin", StringComparison.OrdinalIgnoreCase) ||
                                string.Equals(r, "QuanTriVien", StringComparison.OrdinalIgnoreCase))
                                return true;
                        }
                    }
                    catch { }
                }
            }
            return false;
        }

        // ==============================================================
        // 1. GET: api/orders (U039, U044: Danh sách đơn hàng)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetOrders([FromQuery] int? userId = null, [FromQuery] string? status = null)
        {
            try
            {
                var currentUid = GetCurrentUserId();
                if (!currentUid.HasValue)
                {
                    return Unauthorized(ApiResponse<object>.Fail("Vui lòng đăng nhập để xem danh sách đơn hàng."));
                }

                bool isAdmin = IsCurrentUserAdmin();
                IQueryable<DonHang> query = _context.DonHangs;

                if (isAdmin)
                {
                    if (userId.HasValue && userId.Value > 0)
                    {
                        query = query.Where(o => o.NguoiDungId == userId.Value);
                    }
                }
                else
                {
                    // BOLA/IDOR protection: Khách hàng thường chỉ được xem đơn hàng của chính mình
                    query = query.Where(o => o.NguoiDungId == currentUid.Value);
                }

                if (!string.IsNullOrWhiteSpace(status) && status != "All")
                {
                    if (status == "YeuCauDoiTra" || status == "DoiTra")
                    {
                        query = query.Where(o => o.TrangThaiDonHang == "YeuCauDoiTra" || o.TrangThaiDonHang == "DaDoiTra");
                    }
                    else
                    {
                        query = query.Where(o => o.TrangThaiDonHang == status);
                    }
                }

                var orders = await query
                    .OrderByDescending(o => o.NgayDat)
                    .ToListAsync();

                // Kiểm tra thời gian thực và tự động hủy các đơn quá hạn thanh toán 48 giờ (2 ngày)
                bool hasAnyExpiredCancelled = false;
                foreach (var o in orders)
                {
                    if (await CheckAndCancelIfPaymentExpiredAsync(o))
                    {
                        hasAnyExpiredCancelled = true;
                    }
                }
                if (hasAnyExpiredCancelled && !string.IsNullOrWhiteSpace(status) && status != "All" && status != "DaHuy")
                {
                    orders = orders.Where(o => o.TrangThaiDonHang == status).ToList();
                }

                var orderIds = orders.Select(o => o.DonHangId).ToList();

                var shopIds = orders.Select(o => o.CuaHangId).Distinct().ToList();
                var shops = await _context.CuaHangs
                    .Where(s => shopIds.Contains(s.CuaHangId))
                    .ToDictionaryAsync(s => s.CuaHangId, s => new
                    {
                        s.CuaHangId,
                        s.TenCuaHang,
                        s.SoDienThoai,
                        s.DiaChi,
                        s.Logo
                    });

                var doiTras = await _context.DoiTras
                    .Where(d => orderIds.Contains(d.DonHangId))
                    .OrderByDescending(d => d.NgayTao)
                    .ThenByDescending(d => d.DoiTraId)
                    .ToListAsync();
                var latestDoiTraPerOrder = doiTras
                    .GroupBy(d => d.DonHangId)
                    .ToDictionary(g => g.Key, g => g.First());

                var details = await _context.ChiTietDonHangs
                    .Where(c => orderIds.Contains(c.DonHangId))
                    .ToListAsync();

                var sanPhamIds = details.Select(d => d.SanPhamId).Distinct().ToList();

                var rawImages = await _context.HinhAnhSanPhams
                    .Where(h => sanPhamIds.Contains(h.SanPhamId))
                    .ToListAsync();

                var mainImages = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

                var result = orders.Select(o => new
                {
                    o.DonHangId,
                    o.NguoiDungId,
                    o.CuaHangId,
                    TenCuaHang = shops.ContainsKey(o.CuaHangId) ? shops[o.CuaHangId].TenCuaHang : (o.CuaHangId > 0 ? $"Gian Hàng #{o.CuaHangId}" : "Gian Hàng Đối Tác"),
                    CuaHang = shops.ContainsKey(o.CuaHangId) ? shops[o.CuaHangId] : null,
                    DoiTra = latestDoiTraPerOrder.ContainsKey(o.DonHangId) ? new
                    {
                        latestDoiTraPerOrder[o.DonHangId].DoiTraId,
                        latestDoiTraPerOrder[o.DonHangId].LyDo,
                        latestDoiTraPerOrder[o.DonHangId].MoTa,
                        latestDoiTraPerOrder[o.DonHangId].AnhMinhChung,
                        latestDoiTraPerOrder[o.DonHangId].TrangThai,
                        latestDoiTraPerOrder[o.DonHangId].PhanHoiAdmin,
                        latestDoiTraPerOrder[o.DonHangId].PhanHoiNguoiBan,
                        latestDoiTraPerOrder[o.DonHangId].NganHangHoanTien,
                        latestDoiTraPerOrder[o.DonHangId].SoTaiKhoanHoanTien,
                        latestDoiTraPerOrder[o.DonHangId].TenChuTaiKhoanHoanTien,
                        latestDoiTraPerOrder[o.DonHangId].NgayTao,
                        latestDoiTraPerOrder[o.DonHangId].NgayCapNhat
                    } : null,
                    o.DiaChiId,
                    o.MaGiamGiaId,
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
                    o.GhiChu,
                    o.NgayDat,
                    o.NgayGiaoHang,
                    o.NgayCapNhat,
                    o.TrangThaiQuyetToan,
                    o.NgayQuyetToan,
                    isWithinWarranty = (o.TrangThaiDonHang == "HoanThanh" || o.TrangThaiDonHang == "HoanTat" || o.TrangThaiDonHang == "DaGiao") 
                        && (DateTime.Now - (o.NgayGiaoHang ?? o.NgayCapNhat ?? o.NgayDat)).TotalDays < 3,
                    ChiTietDonHangs = details.Where(c => c.DonHangId == o.DonHangId).Select(c => new
                    {
                        c.ChiTietDonHangId,
                        c.DonHangId,
                        c.SanPhamId,
                        c.BienTheId,
                        c.TenBienThe,
                        c.TenSanPham,
                        c.SoLuong,
                        c.DonGia,
                        c.ThanhTien,
                        HinhAnhChinh = mainImages.ContainsKey(c.SanPhamId)
                            ? mainImages[c.SanPhamId]
                            : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80"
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
        // 2. GET: api/orders/{id} (U040: Chi tiết một đơn hàng)
        // ==============================================================
        [HttpGet("{id}")]
        public async Task<IActionResult> GetOrderById(int id)
        {
            try
            {
                var order = await _context.DonHangs.FindAsync(id);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng này"));
                }

                // Kiểm tra và tự động hủy nếu đơn quá hạn thanh toán 48 giờ
                await CheckAndCancelIfPaymentExpiredAsync(order);

                // Phòng thủ BOLA / IDOR: Chỉ cho phép Người mua sở hữu đơn, Chủ gian hàng bán đơn hoặc Quản trị viên
                var currentUserId = GetCurrentUserId();
                bool isAdmin = IsCurrentUserAdmin();
                bool isBuyer = currentUserId.HasValue && order.NguoiDungId == currentUserId.Value;
                bool isSeller = false;
                if (currentUserId.HasValue && order.CuaHangId > 0)
                {
                    isSeller = await _context.CuaHangs.AnyAsync(s => s.CuaHangId == order.CuaHangId && s.NguoiBanId == currentUserId.Value);
                }

                if (!isAdmin && !isBuyer && !isSeller)
                {
                    return StatusCode(403, ApiResponse<object>.Fail("Bạn không có quyền truy cập hoặc xem chi tiết đơn hàng này."));
                }

                var details = await _context.ChiTietDonHangs
                    .Where(c => c.DonHangId == id)
                    .ToListAsync();

                var histories = await _context.LichSuDonHangs
                    .Where(l => l.DonHangId == id)
                    .OrderByDescending(l => l.ThoiGianCapNhat)
                    .ToListAsync();

                var sanPhamIds = details.Select(d => d.SanPhamId).Distinct().ToList();

                var rawImages = await _context.HinhAnhSanPhams
                    .Where(h => sanPhamIds.Contains(h.SanPhamId))
                    .ToListAsync();

                var mainImages = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

                var shop = await _context.CuaHangs
                    .Where(s => s.CuaHangId == order.CuaHangId)
                    .Select(s => new
                    {
                        s.CuaHangId,
                        s.TenCuaHang,
                        s.SoDienThoai,
                        s.DiaChi,
                        s.Logo
                    })
                    .FirstOrDefaultAsync();

                var doiTra = await _context.DoiTras
                    .Where(d => d.DonHangId == id)
                    .OrderByDescending(d => d.NgayTao)
                    .ThenByDescending(d => d.DoiTraId)
                    .Select(d => new
                    {
                        d.DoiTraId,
                        d.LyDo,
                        d.MoTa,
                        d.AnhMinhChung,
                        d.TrangThai,
                        d.PhanHoiAdmin,
                        d.PhanHoiNguoiBan,
                        d.NganHangHoanTien,
                        d.SoTaiKhoanHoanTien,
                        d.TenChuTaiKhoanHoanTien,
                        d.NgayTao,
                        d.NgayCapNhat
                    })
                    .FirstOrDefaultAsync();

                var result = new
                {
                    order.DonHangId,
                    order.NguoiDungId,
                    order.CuaHangId,
                    TenCuaHang = shop?.TenCuaHang ?? (order.CuaHangId > 0 ? $"Gian Hàng #{order.CuaHangId}" : "Gian Hàng Đối Tác"),
                    CuaHang = shop,
                    DoiTra = doiTra,
                    order.TenNguoiNhan,
                    order.SoDienThoaiNhan,
                    order.DiaChiGiaoHang,
                    order.TienHang,
                    order.PhiVanChuyen,
                    order.TienGiam,
                    order.TongTien,
                    order.PhuongThucThanhToan,
                    order.TrangThaiThanhToan,
                    order.TrangThaiDonHang,
                    order.GhiChu,
                    order.NgayDat,
                    order.NgayGiaoHang,
                    order.NgayCapNhat,
                    order.TrangThaiQuyetToan,
                    order.NgayQuyetToan,
                    order.TyLeHoaHong,
                    order.TienHoaHong,
                    order.SoTienQuyetToan,
                    order.KyHoaHongId,
                    isWithinWarranty = (order.TrangThaiDonHang == "HoanThanh" || order.TrangThaiDonHang == "HoanTat" || order.TrangThaiDonHang == "DaGiao") 
                        && (DateTime.Now - (order.NgayGiaoHang ?? order.NgayCapNhat ?? order.NgayDat)).TotalDays < 3,
                    ChiTietDonHangs = details.Select(c => new
                    {
                        c.ChiTietDonHangId,
                        c.SanPhamId,
                        c.BienTheId,
                        c.TenBienThe,
                        c.TenSanPham,
                        c.SoLuong,
                        c.DonGia,
                        c.ThanhTien,
                        HinhAnhChinh = mainImages.ContainsKey(c.SanPhamId)
                            ? mainImages[c.SanPhamId]
                            : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80"
                    }).ToList(),
                    LichSuDonHang = histories
                };

                return Ok(ApiResponse<object>.Ok(result, "Lấy chi tiết đơn hàng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. POST: api/orders (U032, U037: Quy trình 2 Mua sắm & Đặt hàng)
        // ==============================================================
        [HttpPost]
        public async Task<IActionResult> CreateOrder([FromBody] CreateOrderDto model)
        {
            // BẮT BUỘC ĐĂNG NHẬP: Khách vãng lai muốn đặt hàng phải đăng nhập hoặc đăng ký tài khoản
            var currentUid = GetCurrentUserId() ?? (model.UserId > 0 ? model.UserId : (int?)null);
            if (!currentUid.HasValue || currentUid.Value <= 0)
            {
                return BadRequest(ApiResponse<object>.Fail("Khách vãng lai không thể đặt hàng trực tiếp. Vui lòng đăng nhập hoặc đăng ký tài khoản Bookora để đặt hàng và theo dõi đơn!"));
            }

            var buyerUser = await _context.NguoiDungs.FindAsync(currentUid.Value);
            if (buyerUser == null)
            {
                return BadRequest(ApiResponse<object>.Fail("Tài khoản người dùng không tồn tại. Vui lòng đăng nhập hoặc đăng ký tài khoản hợp lệ!"));
            }

            if (!buyerUser.TrangThai)
            {
                return BadRequest(ApiResponse<object>.Fail("Tài khoản của bạn hiện đang bị khóa hoặc hạn chế giao dịch. Vui lòng liên hệ ban quản trị."));
            }

            int validBuyerId = buyerUser.NguoiDungId;

            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                // Lấy danh sách sản phẩm và số lượng cần mua (hỗ trợ mua trực tiếp hoặc qua giỏ hàng)
                List<ChiTietGioHang> cartItems = new List<ChiTietGioHang>();
                List<(int SanPhamId, int? BienTheId, int SoLuong)> orderItems = new();

                if (model.DirectItems != null && model.DirectItems.Count > 0)
                {
                    foreach (var d in model.DirectItems)
                    {
                        if (d.SanPhamId > 0 && d.SoLuong > 0)
                            orderItems.Add((d.SanPhamId, d.BienTheId, d.SoLuong));
                    }
                }
                else if (model.ItemIds != null && model.ItemIds.Count > 0)
                {
                    cartItems = await _context.ChiTietGioHangs
                        .Where(c => model.ItemIds.Contains(c.ChiTietGioHangId))
                        .ToListAsync();
                    foreach (var c in cartItems)
                        orderItems.Add((c.SanPhamId, c.BienTheId, c.SoLuong));
                }
                else
                {
                    var userCart = await _context.GioHangs.FirstOrDefaultAsync(g => g.NguoiDungId == validBuyerId);
                    if (userCart != null)
                    {
                        cartItems = await _context.ChiTietGioHangs
                            .Where(c => c.GioHangId == userCart.GioHangId)
                            .ToListAsync();
                        foreach (var c in cartItems)
                            orderItems.Add((c.SanPhamId, c.BienTheId, c.SoLuong));
                    }
                }

                if (orderItems.Count == 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Không có sản phẩm nào trong đơn hàng"));
                }

                var productIds = orderItems.Select(c => c.SanPhamId).Distinct().ToList();
                var products = await _context.SanPhams
                    .Where(s => productIds.Contains(s.SanPhamId))
                    .ToListAsync();

                var variantIds = orderItems.Where(c => c.BienTheId.HasValue).Select(c => c.BienTheId!.Value).Distinct().ToList();
                var variants = variantIds.Count > 0
                    ? await _context.BienTheSanPhams.Where(b => variantIds.Contains(b.BienTheId)).ToListAsync()
                    : new List<BienTheSanPham>();

                // Kiểm tra tồn kho và nhóm sản phẩm theo từng Cửa Hàng (Shop)
                var itemsWithProduct = new List<(int SanPhamId, int? BienTheId, int SoLuong, SanPham Product, BienTheSanPham? Variant, int ShopId, decimal UnitPrice, string? Snapshot)>();
                foreach (var item in orderItems)
                {
                    var p = products.FirstOrDefault(s => s.SanPhamId == item.SanPhamId);
                    if (p == null)
                    {
                        return BadRequest(ApiResponse<object>.Fail($"Sản phẩm mã {item.SanPhamId} không tồn tại"));
                    }

                    if (p.CuaHangId <= 0)
                    {
                        return BadRequest(ApiResponse<object>.Fail($"Sản phẩm '{p.TenSanPham}' chưa được gắn gian hàng hợp lệ trên hệ thống."));
                    }

                    bool isProductActive = p.TrangThaiHoatDong && (p.TrangThai == "Approved" || p.TrangThai == "DaDuyet" || p.TrangThai == "DangBan");
                    if (!isProductActive)
                    {
                        return BadRequest(ApiResponse<object>.Fail($"Tác phẩm '{p.TenSanPham}' hiện đang tạm ngừng kinh doanh hoặc chưa được phê duyệt mở bán."));
                    }

                    var shop = await _context.CuaHangs.FirstOrDefaultAsync(s => s.CuaHangId == p.CuaHangId);
                    if (shop == null || !shop.TrangThai)
                    {
                        return BadRequest(ApiResponse<object>.Fail($"Gian hàng '{shop?.TenCuaHang ?? $"Shop #{p.CuaHangId}"}' hiện đang tạm ngưng hoạt động hoặc bị khóa."));
                    }

                    BienTheSanPham? v = null;
                    string? snapshot = null;
                    decimal unitPrice = p.GiaKhuyenMai ?? p.Gia;

                    if (item.BienTheId.HasValue && item.BienTheId.Value > 0)
                    {
                        v = variants.FirstOrDefault(b => b.BienTheId == item.BienTheId.Value);
                        if (v == null || !v.TrangThai)
                        {
                            return BadRequest(ApiResponse<object>.Fail($"Phân loại của sản phẩm '{p.TenSanPham}' không còn khả dụng"));
                        }
                        if (v.SoLuongTon < item.SoLuong)
                        {
                            return BadRequest(ApiResponse<object>.Fail($"Phân loại '{v.GiaTri1}' của '{p.TenSanPham}' không đủ tồn kho (còn {v.SoLuongTon})"));
                        }
                        unitPrice = v.GiaKhuyenMai ?? v.Gia;
                        snapshot = (string.IsNullOrWhiteSpace(v.TenNhom1) ? "Phân loại" : v.TenNhom1) + ": " + v.GiaTri1 + (!string.IsNullOrWhiteSpace(v.GiaTri2) ? $" - {v.GiaTri2}" : "");
                    }
                    else
                    {
                        if (p.SoLuongTon < item.SoLuong)
                        {
                            return BadRequest(ApiResponse<object>.Fail($"Sản phẩm '{p.TenSanPham}' không đủ số lượng tồn kho (còn {p.SoLuongTon})"));
                        }
                    }

                    itemsWithProduct.Add((item.SanPhamId, item.BienTheId, item.SoLuong, p, v, p.CuaHangId, unitPrice, snapshot));
                }

                // Kiểm tra giới hạn khóa COD: nếu người mua chọn COD mà có bất kỳ Shop nào nợ sàn vượt quá 200.000đ thì chặn lại
                bool isCodRequested = !((model.PhuongThucThanhToan ?? "").ToLower().Contains("chuyenkhoan")
                    || (model.PhuongThucThanhToan ?? "").ToLower().Contains("qr")
                    || (model.PhuongThucThanhToan ?? "").ToLower().Contains("vietqr")
                    || (model.PhuongThucThanhToan ?? "").ToLower().Contains("bank"));

                if (isCodRequested)
                {
                    var distinctShopIds = itemsWithProduct.Select(x => x.ShopId).Distinct().ToList();
                    foreach (var sId in distinctShopIds)
                    {
                        var sWallet = await _walletService.GetOrCreateWalletAsync(sId);
                        if (sWallet.SoDuKhaDung < -200000m)
                        {
                            var sShop = await _context.CuaHangs.FindAsync(sId);
                            string sName = sShop?.TenCuaHang ?? $"Shop #{sId}";
                            return BadRequest(ApiResponse<object>.Fail($"Gian hàng '{sName}' hiện đang tạm khóa hình thức thanh toán khi nhận hàng (COD) do nợ hoa hồng vượt hạn mức cho phép (-200.000đ). Quý khách vui lòng chọn phương thức Chuyển khoản VietQR để tiếp tục đặt hàng."));
                        }
                    }
                }

                // Hỗ trợ đồng thời 2 loại voucher: Voucher của từng Shop + 1 Voucher Toàn Sàn của Admin
                var shopVoucherMap = new Dictionary<int, MaGiamGia>();
                if (model.ShopVouchers != null && model.ShopVouchers.Count > 0)
                {
                    var vIds = model.ShopVouchers.Select(x => x.VoucherId).Distinct().ToList();
                    var loadedVouchers = await _context.MaGiamGias
                        .Where(v => vIds.Contains(v.MaGiamGiaId) && v.TrangThai && (v.NgayKetThuc == default || DateTime.Now <= v.NgayKetThuc))
                        .ToListAsync();
                    foreach (var item in model.ShopVouchers)
                    {
                        var matched = loadedVouchers.FirstOrDefault(v => v.MaGiamGiaId == item.VoucherId &&
                            ((v.CuaHangId.HasValue && v.CuaHangId.Value == item.ShopId) ||
                             ((!v.CuaHangId.HasValue || v.CuaHangId.Value <= 0) && item.ShopId == 1 && (v.MaCode == "SHOP" || (v.MoTa != null && v.MoTa.Contains("gian hàng"))))));
                        if (matched != null)
                        {
                            shopVoucherMap[item.ShopId] = matched;
                        }
                    }
                }

                MaGiamGia? fallbackShopVoucher = null;
                var svId = model.ShopVoucherId ?? model.MaGiamGiaId;
                if (svId.HasValue && svId.Value > 0)
                {
                    var v = await _context.MaGiamGias.FindAsync(svId.Value);
                    if (v != null && v.TrangThai && (v.NgayKetThuc == default || DateTime.Now <= v.NgayKetThuc))
                    {
                        bool isShop = (v.CuaHangId.HasValue && v.CuaHangId.Value > 0) || v.MaCode == "SHOP" || (v.MoTa != null && v.MoTa.Contains("gian hàng"));
                        if (isShop)
                        {
                            fallbackShopVoucher = v;
                        }
                    }
                }

                MaGiamGia? platformVoucher = null;
                var pvId = model.PlatformVoucherId ?? (fallbackShopVoucher == null && shopVoucherMap.Count == 0 ? model.MaGiamGiaId : null);
                if (pvId.HasValue && pvId.Value > 0)
                {
                    var v = await _context.MaGiamGias.FindAsync(pvId.Value);
                    if (v != null && v.TrangThai && (v.NgayKetThuc == default || DateTime.Now <= v.NgayKetThuc))
                    {
                        bool isPlatform = (v.CuaHangId == null || v.CuaHangId.Value <= 0) && v.MaCode != "SHOP" && !(v.MoTa != null && v.MoTa.Contains("gian hàng"));
                        if (isPlatform)
                        {
                            platformVoucher = v;
                        }
                    }
                }

                // ==============================================================
                // KIỂM TRA: 1 tài khoản chỉ được sử dụng 1 mã 1 lần
                // Áp dụng từ 2026-11-24 18:25:00. Các giao dịch trước đó giữ nguyên.
                // ==============================================================
                int requestedBuyerId = validBuyerId;
                if (requestedBuyerId > 0)
                {
                    var voucherIdsToCheck = new List<int>();
                    if (platformVoucher != null) voucherIdsToCheck.Add(platformVoucher.MaGiamGiaId);
                    foreach (var sv in shopVoucherMap.Values) voucherIdsToCheck.Add(sv.MaGiamGiaId);
                    if (fallbackShopVoucher != null) voucherIdsToCheck.Add(fallbackShopVoucher.MaGiamGiaId);
                    voucherIdsToCheck = voucherIdsToCheck.Distinct().ToList();

                    if (voucherIdsToCheck.Count > 0)
                    {
                        bool alreadyUsed = await _context.SuDungMaGiamGias.AnyAsync(s =>
                            voucherIdsToCheck.Contains(s.MaGiamGiaId) &&
                            s.NguoiDungId == requestedBuyerId &&
                            s.ThoiGianSuDung >= VOUCHER_POLICY_CUTOFF_DATE
                        );
                        if (alreadyUsed)
                        {
                            return BadRequest(ApiResponse<object>.Fail("Mã này bạn đã sử dụng"));
                        }
                    }
                }

                // Lấy thông tin Tỉnh/Thành phố nhận hàng của người mua để tính phí ship theo vị trí kho
                string buyerProvince = "";
                if (model.DiaChiId.HasValue && model.DiaChiId.Value > 0)
                {
                    var addr = await _context.DiaChis.FindAsync(model.DiaChiId.Value);
                    if (addr != null && !string.IsNullOrWhiteSpace(addr.TinhThanh))
                    {
                        buyerProvince = addr.TinhThanh.Trim();
                    }
                }
                if (string.IsNullOrWhiteSpace(buyerProvince) && !string.IsNullOrWhiteSpace(model.TinhThanh))
                {
                    buyerProvince = model.TinhThanh.Trim();
                }
                if (string.IsNullOrWhiteSpace(buyerProvince) && !string.IsNullOrWhiteSpace(model.DiaChiGiaoHang))
                {
                    var parts = model.DiaChiGiaoHang.Split(new[] { ',', '-' }, StringSplitOptions.RemoveEmptyEntries);
                    if (parts.Length > 0)
                    {
                        buyerProvince = parts.Last().Trim();
                    }
                }

                var shopGroups = itemsWithProduct.GroupBy(x => x.ShopId).ToList();
                var createdOrders = new List<DonHang>();

                // Tính tổng tiền hàng của tất cả sản phẩm trong toàn bộ giỏ hàng
                decimal totalCartGoods = itemsWithProduct.Sum(x => x.UnitPrice * x.SoLuong);
                var nowOrder = DateTime.Now;

                // Kiểm tra tính hợp lệ của Voucher Toàn Sàn (Admin) trên tổng giá trị toàn bộ giỏ hàng
                bool isPlatformVoucherValid = platformVoucher != null 
                    && platformVoucher.TrangThai 
                    && (platformVoucher.NgayKetThuc >= nowOrder || platformVoucher.NgayKetThuc == default) 
                    && (!platformVoucher.SoLuotSuDung.HasValue || platformVoucher.SoLuotDaSuDung < platformVoucher.SoLuotSuDung.Value)
                    && totalCartGoods >= platformVoucher.DonHangToiThieu;

                bool isPlatformFreeship = isPlatformVoucherValid && platformVoucher != null && string.Equals(platformVoucher.LoaiGiamGia, "Freeship", StringComparison.OrdinalIgnoreCase);
                decimal totalPlatformGoodsDisc = 0;
                decimal remainingPlatformGoodsDisc = 0;
                decimal remainingPlatformShipDisc = 0;

                if (isPlatformVoucherValid && platformVoucher != null)
                {
                    if (isPlatformFreeship)
                    {
                        remainingPlatformShipDisc = platformVoucher.GiaTriGiam > 0 ? platformVoucher.GiaTriGiam : 999999999m;
                    }
                    else if (string.Equals(platformVoucher.LoaiGiamGia, "PhanTram", StringComparison.OrdinalIgnoreCase) || platformVoucher.LoaiGiamGia == "%")
                    {
                        totalPlatformGoodsDisc = totalCartGoods * (platformVoucher.GiaTriGiam / 100m);
                        if (platformVoucher.GiamToiDa.HasValue && platformVoucher.GiamToiDa.Value > 0 && totalPlatformGoodsDisc > platformVoucher.GiamToiDa.Value)
                        {
                            totalPlatformGoodsDisc = platformVoucher.GiamToiDa.Value;
                        }
                        totalPlatformGoodsDisc = Math.Min(totalPlatformGoodsDisc, totalCartGoods);
                        remainingPlatformGoodsDisc = totalPlatformGoodsDisc;
                    }
                    else
                    {
                        totalPlatformGoodsDisc = Math.Min(totalCartGoods, platformVoucher.GiaTriGiam);
                        remainingPlatformGoodsDisc = totalPlatformGoodsDisc;
                    }

                    // Tăng số lượt sử dụng voucher toàn sàn 1 lần duy nhất cho toàn bộ đơn thanh toán
                    platformVoucher.SoLuotDaSuDung += 1;
                }

                // Lấy định mức đơn hàng tối thiểu để được Freeship từ bảng Cấu hình hệ thống (mặc định 250.000đ nếu chưa cấu hình)
                decimal freeshipMinTotal = 250000m;
                var freeshipConfig = await _context.CauHinhHeThongs
                    .AsNoTracking()
                    .FirstOrDefaultAsync(c => c.TenCauHinh == "FREESHIP_MIN_TOTAL");
                if (freeshipConfig != null && decimal.TryParse(freeshipConfig.GiaTri, out var parsedMin) && parsedMin > 0)
                {
                    freeshipMinTotal = parsedMin;
                }

                // Lấy tỷ lệ hoa hồng sàn hiện tại và kỳ hoa hồng đang áp dụng để chốt Snapshot vĩnh viễn cho đơn hàng mới
                decimal currentCommissionRate = 7.5m;
                int? currentKyHoaHongId = null;
                var activePeriod = await _context.KyHoaHongs
                    .AsNoTracking()
                    .OrderByDescending(k => k.KyHoaHongId)
                    .FirstOrDefaultAsync(k => k.TrangThai == "DangApDung");
                if (activePeriod != null)
                {
                    currentCommissionRate = activePeriod.TyLeHoaHong;
                    currentKyHoaHongId = activePeriod.KyHoaHongId;
                }
                else
                {
                    var commRateConfig = await _context.CauHinhHeThongs
                        .AsNoTracking()
                        .FirstOrDefaultAsync(c => c.TenCauHinh == "HOA_HONG_SAN");
                    if (commRateConfig != null && decimal.TryParse(commRateConfig.GiaTri, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var parsedCommRate) && parsedCommRate >= 0)
                    {
                        currentCommissionRate = parsedCommRate;
                    }
                }

                for (int shopIndex = 0; shopIndex < shopGroups.Count; shopIndex++)
                {
                    var group = shopGroups[shopIndex];
                    bool isLastShop = (shopIndex == shopGroups.Count - 1);
                    int shopId = group.Key;
                    var shop = await _context.CuaHangs.FindAsync(shopId);

                    decimal tienHangShop = 0;
                    foreach (var item in group)
                    {
                        tienHangShop += item.UnitPrice * item.SoLuong;
                    }

                    // Phí vận chuyển tính toán theo vị trí kho Shop vs Địa chỉ nhận của Người mua:
                    // - Cùng tỉnh (Nội tỉnh / Nội thành): 18.000đ
                    // - Khác tỉnh (Liên tỉnh): 32.000đ
                    // - Đơn hàng từ shop >= freeshipMinTotal: MIỄN PHÍ SHIP (0đ)
                    decimal baseShippingFee = 22000;
                    if (shop != null && !string.IsNullOrWhiteSpace(shop.TinhThanh) && !string.IsNullOrWhiteSpace(buyerProvince))
                    {
                        var sP = shop.TinhThanh.Trim().ToLower().Replace("tp.", "").Replace("thành phố", "").Replace("tỉnh", "").Trim();
                        var bP = buyerProvince.ToLower().Replace("tp.", "").Replace("thành phố", "").Replace("tỉnh", "").Trim();
                        if (sP == bP || sP.Contains(bP) || bP.Contains(sP))
                        {
                            baseShippingFee = 18000;
                        }
                        else
                        {
                            baseShippingFee = 32000;
                        }
                    }

                    decimal phiVanChuyenShop = tienHangShop >= freeshipMinTotal ? 0 : baseShippingFee;
                    decimal platformShipDiscShop = 0;

                    // Giảm phí ship nếu áp dụng Voucher Freeship toàn sàn của Admin
                    if (isPlatformFreeship && phiVanChuyenShop > 0 && remainingPlatformShipDisc > 0)
                    {
                        platformShipDiscShop = Math.Min(phiVanChuyenShop, remainingPlatformShipDisc);
                        phiVanChuyenShop -= platformShipDiscShop;
                        remainingPlatformShipDisc -= platformShipDiscShop;
                    }

                    // 1. Áp dụng Voucher của Shop (chỉ áp dụng nếu đủ DonHangToiThieu của shop đó và chỉ trừ vào tiền hàng của đúng shop này)
                    decimal tienGiamVoucherShop = 0;
                    MaGiamGia? curShopVoucher = shopVoucherMap.ContainsKey(shopId)
                        ? shopVoucherMap[shopId]
                        : (fallbackShopVoucher != null && fallbackShopVoucher.CuaHangId == shopId ? fallbackShopVoucher : null);

                    bool isShopVoucherValid = curShopVoucher != null 
                        && curShopVoucher.CuaHangId == shopId
                        && curShopVoucher.TrangThai 
                        && (curShopVoucher.NgayKetThuc >= nowOrder || curShopVoucher.NgayKetThuc == default) 
                        && (!curShopVoucher.SoLuotSuDung.HasValue || curShopVoucher.SoLuotDaSuDung < curShopVoucher.SoLuotSuDung.Value);

                    if (isShopVoucherValid && curShopVoucher != null)
                    {
                        if (tienHangShop >= curShopVoucher.DonHangToiThieu)
                        {
                            if (string.Equals(curShopVoucher.LoaiGiamGia, "PhanTram", StringComparison.OrdinalIgnoreCase) || curShopVoucher.LoaiGiamGia == "%")
                            {
                                var disc = tienHangShop * (curShopVoucher.GiaTriGiam / 100m);
                                if (curShopVoucher.GiamToiDa.HasValue && curShopVoucher.GiamToiDa.Value > 0 && disc > curShopVoucher.GiamToiDa.Value)
                                {
                                    disc = curShopVoucher.GiamToiDa.Value;
                                }
                                tienGiamVoucherShop = Math.Min(tienHangShop, disc);
                            }
                            else
                            {
                                tienGiamVoucherShop = Math.Min(tienHangShop, curShopVoucher.GiaTriGiam);
                            }

                            curShopVoucher.SoLuotDaSuDung += 1;
                        }
                    }

                    // 2. Phân bổ Voucher Giảm Giá Toàn Sàn của Sàn theo tỷ trọng tiền hàng của Shop
                    decimal tienGiamVoucherSan = 0;
                    if (isPlatformVoucherValid && !isPlatformFreeship && totalPlatformGoodsDisc > 0)
                    {
                        if (isLastShop)
                        {
                            tienGiamVoucherSan = Math.Min(tienHangShop, remainingPlatformGoodsDisc);
                        }
                        else
                        {
                            tienGiamVoucherSan = totalCartGoods > 0 
                                ? Math.Round(totalPlatformGoodsDisc * (tienHangShop / totalCartGoods), 0)
                                : 0;
                            tienGiamVoucherSan = Math.Min(tienGiamVoucherSan, remainingPlatformGoodsDisc);
                            remainingPlatformGoodsDisc -= tienGiamVoucherSan;
                        }
                    }

                    decimal tienGiamShop = Math.Min(tienHangShop, tienGiamVoucherShop + tienGiamVoucherSan);
                    decimal tongTienShop = Math.Max(0, tienHangShop + phiVanChuyenShop - tienGiamShop);

                    // Xác thực an toàn khóa ngoại NguoiDungId, DiaChiId và MaGiamGiaId tránh lỗi SaveChanges
                    int? validDiaChiId = null;
                    if (model.DiaChiId.HasValue && model.DiaChiId.Value > 0)
                    {
                        var addrExists = await _context.DiaChis.AnyAsync(d => d.DiaChiId == model.DiaChiId.Value);
                        if (addrExists) validDiaChiId = model.DiaChiId.Value;
                    }

                    int? validVoucherId = null;
                    var rawVoucherId = curShopVoucher != null ? curShopVoucher.MaGiamGiaId : (platformVoucher != null && isPlatformVoucherValid ? platformVoucher.MaGiamGiaId : model.MaGiamGiaId);
                    if (rawVoucherId.HasValue && rawVoucherId.Value > 0)
                    {
                        var voucherExists = await _context.MaGiamGias.AnyAsync(v => v.MaGiamGiaId == rawVoucherId.Value);
                        if (voucherExists) validVoucherId = rawVoucherId.Value;
                    }

                    // DOANH THU HÀNG HÓA TỪ GÓC ĐỘ SHOP:
                    // Sàn tự chi trả chi phí trợ giá cho Voucher Toàn Sàn (Platform Voucher).
                    // Shop chỉ phải chịu chiết khấu từ Voucher do chính Shop phát hành!
                    decimal actualGoodsValue = Math.Max(0, tienHangShop - tienGiamVoucherShop);
                    decimal commAmountShop = Math.Round(actualGoodsValue * currentCommissionRate / 100m, 0);

                    bool isQrPaymentOrder = (model.PhuongThucThanhToan ?? "").ToLower().Contains("chuyenkhoan")
                        || (model.PhuongThucThanhToan ?? "").ToLower().Contains("qr")
                        || (model.PhuongThucThanhToan ?? "").ToLower().Contains("vietqr")
                        || (model.PhuongThucThanhToan ?? "").ToLower().Contains("bank");

                    // Đơn QR: Sàn giữ hộ cả tiền ship của khách, Sàn trả lại tiền ship cho Shop tự giao: Thực nhận = (Tiền hàng - Hoa hồng) + Phí ship
                    // Đơn COD: Shop tự cầm tiền mặt từ shipper và tự trả ship: Tiền bán sách thực của Shop = Tiền hàng - Hoa hồng
                    decimal orderSettlementAmount = isQrPaymentOrder
                        ? Math.Max(0, tongTienShop - commAmountShop)
                        : Math.Max(0, actualGoodsValue - commAmountShop);

                    var order = new DonHang
                    {
                        NguoiDungId = validBuyerId,
                        CuaHangId = shopId,
                        DiaChiId = validDiaChiId,
                        MaGiamGiaId = validVoucherId,
                        TenNguoiNhan = model.TenNguoiNhan,
                        SoDienThoaiNhan = model.SoDienThoaiNhan,
                        DiaChiGiaoHang = model.DiaChiGiaoHang,
                        TienHang = tienHangShop,
                        PhiVanChuyen = phiVanChuyenShop,
                        TienGiam = tienGiamShop,
                        TongTien = tongTienShop,
                        PhuongThucThanhToan = model.PhuongThucThanhToan ?? "COD",
                        TrangThaiThanhToan = model.PhuongThucThanhToan == "ChuyenKhoan" ? "ChoThanhToan" : "ChuaThanhToan",
                        TrangThaiDonHang = "ChoXacNhan",
                        GhiChu = model.GhiChu,
                        NgayDat = DateTime.Now,
                        TyLeHoaHong = currentCommissionRate,
                        TienHoaHong = commAmountShop,
                        SoTienQuyetToan = orderSettlementAmount,
                        KyHoaHongId = currentKyHoaHongId
                    };

                    _context.DonHangs.Add(order);
                    await _context.SaveChangesAsync();

                    foreach (var item in group)
                    {
                        var orderDetail = new ChiTietDonHang
                        {
                            DonHangId = order.DonHangId,
                            SanPhamId = item.Product.SanPhamId,
                            BienTheId = item.BienTheId,
                            TenBienThe = item.Snapshot,
                            TenSanPham = item.Product.TenSanPham,
                            DonGia = item.UnitPrice,
                            SoLuong = item.SoLuong,
                            ThanhTien = item.UnitPrice * item.SoLuong
                        };
                        _context.ChiTietDonHangs.Add(orderDetail);

                        // Trừ tồn kho & cộng số lượng đã bán trên Biến thể (nếu có)
                        if (item.Variant != null)
                        {
                            item.Variant.SoLuongTon -= item.SoLuong;
                            item.Variant.SoLuongDaBan += item.SoLuong;
                        }

                        // Trừ tồn kho & cộng số lượng đã bán trên Sản phẩm cha
                        item.Product.SoLuongTon -= item.SoLuong;
                        item.Product.SoLuongDaBan += item.SoLuong;
                    }

                    _context.LichSuDonHangs.Add(new LichSuDonHang
                    {
                        DonHangId = order.DonHangId,
                        TrangThai = "ChoXacNhan",
                        GhiChu = "Khách hàng tạo đơn hàng",
                        ThoiGianCapNhat = DateTime.Now
                    });

                    // Ghi nhận chi tiết sử dụng voucher Shop (nếu có)
                    if (curShopVoucher != null)
                    {
                        _context.SuDungMaGiamGias.Add(new SuDungMaGiamGia
                        {
                            MaGiamGiaId = curShopVoucher.MaGiamGiaId,
                            NguoiDungId = validBuyerId,
                            DonHangId = order.DonHangId,
                            SoTienGiam = tienGiamVoucherShop,
                            ThoiGianSuDung = DateTime.Now
                        });
                    }

                    // Ghi nhận chi tiết sử dụng voucher Toàn Sàn (nếu có)
                    if (platformVoucher != null && isPlatformVoucherValid)
                    {
                        _context.SuDungMaGiamGias.Add(new SuDungMaGiamGia
                        {
                            MaGiamGiaId = platformVoucher.MaGiamGiaId,
                            NguoiDungId = validBuyerId,
                            DonHangId = order.DonHangId,
                            SoTienGiam = tienGiamVoucherSan + platformShipDiscShop,
                            ThoiGianSuDung = DateTime.Now
                        });
                    }

                    // Thông báo đơn hàng cho khách hàng
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = validBuyerId,
                        TieuDe = $"Đặt hàng thành công đơn #{order.DonHangId}",
                        NoiDung = $"Đơn hàng từ Shop #{shopId} trị giá {tongTienShop:N0}đ đã được tiếp nhận và đang ở trạng thái Chờ xác nhận.",
                        LoaiThongBao = "DonHang",
                        MaThamChieu = order.DonHangId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });

                    createdOrders.Add(order);
                }

                // Xóa sản phẩm khỏi giỏ hàng nếu mua từ giỏ
                if (cartItems.Count > 0)
                {
                    _context.ChiTietGioHangs.RemoveRange(cartItems);
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                // Cập nhật số dư đang chờ cho từng Shop và Quỹ Trợ Giá Khuyến Mãi
                foreach (var ord in createdOrders)
                {
                    try
                    {
                        await _walletService.AddPendingOrderAsync(ord);
                    }
                    catch { }

                    if (_fundService != null)
                    {
                        try
                        {
                            var usages = await (from s in _context.SuDungMaGiamGias
                                                join m in _context.MaGiamGias on s.MaGiamGiaId equals m.MaGiamGiaId
                                                where s.DonHangId == ord.DonHangId
                                                select new { s.SoTienGiam, s.MaGiamGiaId, m.CuaHangId }).ToListAsync();

                            decimal shopDisc = 0;
                            int? shopVoucherId = null;
                            decimal platDisc = 0;
                            int? platVoucherId = null;

                            foreach (var u in usages)
                            {
                                if (u.CuaHangId == ord.CuaHangId)
                                {
                                    shopDisc += u.SoTienGiam;
                                    shopVoucherId = u.MaGiamGiaId;
                                }
                                else if (u.CuaHangId == null)
                                {
                                    platDisc += u.SoTienGiam;
                                    platVoucherId = u.MaGiamGiaId;
                                }
                            }

                            if (shopDisc > 0 || platDisc > 0)
                            {
                                await _fundService.ProcessOrderVoucherFundAsync(
                                    ord.DonHangId,
                                    ord.CuaHangId,
                                    shopDisc,
                                    platDisc,
                                    shopVoucherId,
                                    platVoucherId
                                );
                            }
                        }
                        catch { }
                    }
                }

                // Kích hoạt gửi email thông báo tự động (cho Người Mua, Người Bán COD, hoặc Admin MB Bank)
                var createdOrderIds = createdOrders.Select(o => o.DonHangId).ToList();
                _ = Task.Run(async () =>
                {
                    try
                    {
                        using var scope = _scopeFactory.CreateScope();
                        var scopedContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                        var scopedEmail = scope.ServiceProvider.GetRequiredService<Bookora.Api.Services.EmailService>();
                        var scopedConfig = scope.ServiceProvider.GetRequiredService<IConfiguration>();

                        var dbOrders = await scopedContext.DonHangs
                            .AsNoTracking()
                            .Where(d => createdOrderIds.Contains(d.DonHangId))
                            .ToListAsync();

                        var allDetails = await scopedContext.ChiTietDonHangs
                            .AsNoTracking()
                            .Where(c => createdOrderIds.Contains(c.DonHangId))
                            .ToListAsync();

                        var buyerId = dbOrders.FirstOrDefault()?.NguoiDungId ?? validBuyerId;
                        var buyer = await scopedContext.NguoiDungs.AsNoTracking().FirstOrDefaultAsync(u => u.NguoiDungId == buyerId);
                        var buyerEmail = !string.IsNullOrWhiteSpace(model.Email) ? model.Email.Trim() : (buyer?.Email ?? buyerUser.Email);

                        // Tìm tài khoản Admin duy nhất trong hệ thống cho trường hợp chuyển khoản MB Bank
                        var adminUser = await scopedContext.NguoiDungs
                            .AsNoTracking()
                            .Where(u => (u.VaiTro == "Admin" || u.VaiTro == "QuanTriVien") && !string.IsNullOrEmpty(u.Email))
                            .OrderBy(u => u.NguoiDungId)
                            .FirstOrDefaultAsync();

                        var adminEmail = adminUser?.Email 
                            ?? scopedConfig["Smtp:From"] 
                            ?? scopedConfig["Smtp:Username"] 
                            ?? "ngh467440@gmail.com";

                        foreach (var ord in dbOrders)
                        {
                            var itemsList = allDetails
                                .Where(c => c.DonHangId == ord.DonHangId)
                                .Select(c => (c.TenSanPham, c.SoLuong, c.DonGia))
                                .ToList();

                            // 1. Gửi email xác nhận đặt hàng cho Người Mua (Buyer)
                            if (!string.IsNullOrWhiteSpace(buyerEmail))
                            {
                                try
                                {
                                    await scopedEmail.SendNewOrderBuyerAsync(
                                        buyerEmail,
                                        ord.TenNguoiNhan ?? buyer?.HoTen ?? "Quý khách",
                                        ord.DonHangId,
                                        ord.PhuongThucThanhToan ?? "COD",
                                        ord.TongTien,
                                        ord.PhiVanChuyen,
                                        ord.TienGiam,
                                        ord.DiaChiGiaoHang ?? "Địa chỉ người mua",
                                        ord.SoDienThoaiNhan ?? buyer?.SoDienThoai ?? "",
                                        itemsList,
                                        CancellationToken.None);
                                }
                                catch (Exception exBuyer)
                                {
                                    Console.WriteLine($"[Email Error] Gửi email cho người mua thất bại: {exBuyer.Message}");
                                }
                            }

                            bool isTransfer = ord.PhuongThucThanhToan != null && 
                                (ord.PhuongThucThanhToan.Contains("ChuyenKhoan", StringComparison.OrdinalIgnoreCase) ||
                                 ord.PhuongThucThanhToan.Contains("bank", StringComparison.OrdinalIgnoreCase) ||
                                 ord.PhuongThucThanhToan.Contains("qr", StringComparison.OrdinalIgnoreCase));

                            if (isTransfer)
                            {
                                // 2. Nếu chọn Chuyển khoản MB Bank / QR: Gửi email cho Admin để đối soát sao kê và xác nhận tiền
                                try
                                {
                                    var shop = await scopedContext.CuaHangs.AsNoTracking().FirstOrDefaultAsync(c => c.CuaHangId == ord.CuaHangId);
                                    var shopName = shop?.TenCuaHang ?? $"Shop #{ord.CuaHangId}";

                                    await scopedEmail.SendNewOrderAdminTransferAsync(
                                        adminEmail,
                                        ord.DonHangId,
                                        ord.TenNguoiNhan ?? "Khách hàng",
                                        ord.SoDienThoaiNhan ?? "",
                                        shopName,
                                        ord.TongTien,
                                        CancellationToken.None);
                                }
                                catch (Exception exAdmin)
                                {
                                    Console.WriteLine($"[Email Error] Gửi email cho admin chuyển khoản thất bại: {exAdmin.Message}");
                                }
                            }
                            else
                            {
                                // 3. Nếu chọn Thanh toán khi nhận hàng (COD):
                                // BẮT BUỘC gửi email tới ĐÚNG SELLER đang sở hữu bán sản phẩm trong đơn hàng này, TUYỆT ĐỐI KHÔNG CỐ ĐỊNH EMAIL NÀO!
                                try
                                {
                                    // B1: Truy xuất Gian Hàng (CuaHang) kèm Người Bán (NguoiBan) theo CuaHangId của đơn
                                    CuaHang? shop = null;
                                    if (ord.CuaHangId > 0)
                                    {
                                        shop = await scopedContext.CuaHangs
                                            .AsNoTracking()
                                            .Include(c => c.NguoiBan)
                                            .FirstOrDefaultAsync(c => c.CuaHangId == ord.CuaHangId);
                                    }

                                    // B2: Nếu không thấy, truy vết qua SanPham trong ChiTietDonHang của đơn này
                                    if (shop == null || shop.NguoiBan == null || string.IsNullOrWhiteSpace(shop.NguoiBan.Email))
                                    {
                                        var firstSanPhamId = allDetails.FirstOrDefault(c => c.DonHangId == ord.DonHangId)?.SanPhamId;
                                        if (firstSanPhamId.HasValue && firstSanPhamId.Value > 0)
                                        {
                                            var product = await scopedContext.SanPhams
                                                .AsNoTracking()
                                                .Include(p => p.CuaHang)
                                                    .ThenInclude(c => c!.NguoiBan)
                                                .FirstOrDefaultAsync(p => p.SanPhamId == firstSanPhamId.Value);

                                            if (product?.CuaHang != null)
                                            {
                                                shop = product.CuaHang;
                                            }
                                        }
                                    }

                                    // B3: Lấy thông tin tài khoản Người Bán (Seller)
                                    NguoiDung? sellerUser = shop?.NguoiBan;
                                    if (sellerUser == null && shop != null && shop.NguoiBanId > 0)
                                    {
                                        sellerUser = await scopedContext.NguoiDungs
                                            .AsNoTracking()
                                            .FirstOrDefaultAsync(u => u.NguoiDungId == shop.NguoiBanId);
                                    }

                                    var sellerEmail = sellerUser?.Email?.Trim();
                                    var shopName = shop?.TenCuaHang ?? (sellerUser != null ? sellerUser.HoTen : $"Shop #{ord.CuaHangId}");

                                    if (!string.IsNullOrWhiteSpace(sellerEmail))
                                    {
                                        Console.WriteLine($"[Order #{ord.DonHangId} - COD] Gửi email thông báo đơn COD mới tới đúng Seller: {sellerEmail} (Gian hàng: {shopName}, NguoiBanId: {shop?.NguoiBanId})");

                                        await scopedEmail.SendNewOrderSellerAsync(
                                            sellerEmail,
                                            shopName,
                                            ord.DonHangId,
                                            ord.TenNguoiNhan ?? buyer?.HoTen ?? "Khách hàng",
                                            ord.SoDienThoaiNhan ?? buyer?.SoDienThoai ?? "",
                                            ord.DiaChiGiaoHang ?? "Địa chỉ nhận",
                                            ord.TongTien,
                                            itemsList,
                                            CancellationToken.None);

                                        Console.WriteLine($"[Order #{ord.DonHangId} - COD] Đã gửi email COD thành công tới đúng Seller ({sellerEmail})");
                                    }
                                    else
                                    {
                                        Console.WriteLine($"[Order #{ord.DonHangId} - COD Warning] Không tìm thấy email của chủ sở hữu gian hàng (CuaHangId: {ord.CuaHangId}). Tuyệt đối không gửi vào email cố định.");
                                    }
                                }
                                catch (Exception exSeller)
                                {
                                    Console.WriteLine($"[Email Error] Gửi email cho người bán COD thất bại: {exSeller.Message}");
                                }
                            }
                        }
                    }
                    catch (Exception exBg)
                    {
                        Console.WriteLine($"[Order Email Task Error]: {exBg.Message}");
                    }
                });

                var primaryOrder = createdOrders[0];
                var totalAllOrders = createdOrders.Sum(o => o.TongTien);

                return Ok(ApiResponse<object>.Ok(new
                {
                    primaryOrder.DonHangId,
                    TongTien = totalAllOrders,
                    primaryOrder.TrangThaiDonHang,
                    OrderCount = createdOrders.Count,
                    Orders = createdOrders.Select(o => new { o.DonHangId, o.CuaHangId, o.TongTien, o.TrangThaiDonHang }).ToList()
                }, createdOrders.Count > 1 ? $"Đã tách thành {createdOrders.Count} đơn hàng theo từng Shop thành công!" : "Đặt hàng thành công!"));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                var fullError = ex.Message;
                var currentInner = ex.InnerException;
                while (currentInner != null)
                {
                    fullError += " | " + currentInner.Message;
                    currentInner = currentInner.InnerException;
                }
                Console.WriteLine($"[OrderController Error] Lỗi khi tạo đơn hàng: {fullError}");
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi khi tạo đơn hàng: {fullError}"));
            }
        }

        // ==============================================================
        // 4. POST: api/orders/{id}/cancel (U042: Hủy đơn hàng)
        // ==============================================================
        [HttpPost("{id}/cancel")]
        [HttpPut("cancel/{id}")]
        public async Task<IActionResult> CancelOrder(int id, [FromBody] CancelOrderDto? model)
        {
            try
            {
                var order = await _context.DonHangs.FindAsync(id);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng cần hủy."));
                }

                // Phòng thủ BOLA / IDOR: Chỉ người mua sở hữu đơn hoặc Quản trị viên mới được hủy đơn
                var currentUserId = GetCurrentUserId();
                bool isAdmin = IsCurrentUserAdmin();
                bool isBuyer = currentUserId.HasValue && order.NguoiDungId == currentUserId.Value;

                if (!isAdmin && !isBuyer)
                {
                    return StatusCode(403, ApiResponse<object>.Fail("Bạn không có quyền hủy đơn hàng của người khác."));
                }

                var (success, message) = await _walletService.CancelOrderAndRollbackAsync(
                    id, 
                    "Customer", 
                    model?.LyDo ?? "Khách hàng tự hủy đơn hàng"
                );

                if (!success)
                {
                    return BadRequest(ApiResponse<object>.Fail(message));
                }

                return Ok(ApiResponse<object>.Ok(null, message));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 5. POST: api/orders/{id}/confirm-received (U043: Đã nhận hàng)
        // ==============================================================
        [HttpPost("{id}/confirm-received")]
        public async Task<IActionResult> ConfirmReceived(int id)
        {
            try
            {
                var order = await _context.DonHangs.FindAsync(id);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng này"));
                }

                // Kiểm tra và tự động hủy nếu đơn quá hạn thanh toán 48 giờ
                await CheckAndCancelIfPaymentExpiredAsync(order);

                // Phòng thủ BOLA / IDOR: Chỉ người mua sở hữu đơn hoặc Quản trị viên mới được xác nhận đã nhận hàng
                var currentUserId = GetCurrentUserId();
                bool isAdmin = IsCurrentUserAdmin();
                bool isBuyer = currentUserId.HasValue && order.NguoiDungId == currentUserId.Value;

                if (!isAdmin && !isBuyer)
                {
                    return StatusCode(403, ApiResponse<object>.Fail("Bạn không có quyền xác nhận nhận hàng cho đơn của người khác."));
                }

                order.TrangThaiDonHang = "HoanThanh";
                order.TrangThaiThanhToan = "DaThanhToan";
                order.NgayCapNhat = DateTime.Now;

                _context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = id,
                    TrangThai = "HoanThanh",
                    GhiChu = "Khách hàng xác nhận đã nhận hàng thành công",
                    ThoiGianCapNhat = DateTime.Now
                });

                await _context.SaveChangesAsync();

                // Kích hoạt Dòng tiền tự động: Cộng tiền doanh thu vào ví Seller (đã trừ hoa hồng sàn)
                try
                {
                    await _walletService.CreditOrderPayoutAsync(order);
                }
                catch (Exception ex)
                {
                    Console.WriteLine("[Wallet Error] Auto-credit payout error: " + ex.Message);
                }

                return Ok(ApiResponse<object>.Ok(null, "Xác nhận nhận hàng thành công. Bạn có thể đánh giá truyện ngay bây giờ!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        private async Task ProcessConfirmPaymentAsync(DonHang order)
        {
            order.TrangThaiThanhToan = "DaThanhToan";
            order.NgayCapNhat = DateTime.Now;

            // 1. Lưu hoặc cập nhật bản ghi ThanhToan
            var payment = await _context.ThanhToans.FirstOrDefaultAsync(t => t.DonHangId == order.DonHangId);
            string safePhuongThuc = order.PhuongThucThanhToan == "COD" ? "COD" : "ChuyenKhoan";
            if (payment == null)
            {
                payment = new ThanhToan
                {
                    DonHangId = order.DonHangId,
                    PhuongThuc = safePhuongThuc,
                    SoTien = order.TongTien,
                    TrangThai = "DaThanhToan",
                    MaGiaoDich = $"VQR{order.DonHangId}_{DateTime.Now:yyyyMMddHHmmss}",
                    ThoiGianThanhToan = DateTime.Now,
                    GhiChu = "Cổng thanh toán VietQR mô phỏng (Sandbox) xác nhận tự động"
                };
                _context.ThanhToans.Add(payment);
            }
            else
            {
                payment.PhuongThuc = safePhuongThuc;
                payment.TrangThai = "DaThanhToan";
                payment.MaGiaoDich = $"VQR{order.DonHangId}_{DateTime.Now:yyyyMMddHHmmss}";
                payment.ThoiGianThanhToan = DateTime.Now;
                payment.GhiChu = "Cổng thanh toán VietQR mô phỏng (Sandbox) xác nhận tự động";
            }

            // 2. Lưu lịch sử đơn hàng
            _context.LichSuDonHangs.Add(new LichSuDonHang
            {
                DonHangId = order.DonHangId,
                TrangThai = order.TrangThaiDonHang,
                GhiChu = "Khách hàng xác nhận đã chuyển khoản qua VietQR (Giả lập thanh toán tức thì)",
                ThoiGianCapNhat = DateTime.Now
            });

            // 3. Thông báo cho Seller chuẩn bị hàng ngay
            var shop = await _context.CuaHangs.FindAsync(order.CuaHangId);
            if (shop != null && shop.NguoiBanId > 0)
            {
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = shop.NguoiBanId,
                    TieuDe = $"Đơn hàng #{order.DonHangId} đã được thanh toán",
                    NoiDung = $"Đơn hàng #{order.DonHangId} (Tổng tiền: {order.TongTien:N0}đ) đã thanh toán thành công qua VietQR. Bạn có thể xác nhận đơn và chuẩn bị hàng!",
                    LoaiThongBao = "DonHang",
                    MaThamChieu = order.DonHangId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });
            }

            // 4. Thông báo cho Người mua
            if (order.NguoiDungId > 0)
            {
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = order.NguoiDungId,
                    TieuDe = $"Thanh toán thành công đơn hàng #{order.DonHangId}",
                    NoiDung = $"Đơn hàng #{order.DonHangId} ({order.TongTien:N0}đ) đã thanh toán thành công qua VietQR. Người bán đang chuẩn bị đóng gói sách cho bạn!",
                    LoaiThongBao = "DonHang",
                    MaThamChieu = order.DonHangId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });
            }
        }

        // ==============================================================
        // 6. PUT/POST: api/orders/{id}/confirm-payment (Tự động xác nhận thanh toán tức thì)
        // ==============================================================
        [HttpPost("{id}/confirm-payment")]
        [HttpPut("{id}/confirm-payment")]
        [HttpPut("{id}/notify-transfer")]
        public async Task<IActionResult> ConfirmPayment(int id)
        {
            try
            {
                var order = await _context.DonHangs.FindAsync(id);
                if (order == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy đơn hàng"));
                }

                // Phòng thủ BOLA / IDOR: Chỉ người mua sở hữu đơn hoặc Quản trị viên mới được xác nhận thanh toán
                var currentUserId = GetCurrentUserId();
                bool isAdmin = IsCurrentUserAdmin();
                bool isBuyer = currentUserId.HasValue && order.NguoiDungId == currentUserId.Value;

                if (!isAdmin && !isBuyer)
                {
                    return StatusCode(403, ApiResponse<object>.Fail("Bạn không có quyền xác nhận thanh toán cho đơn hàng của người khác."));
                }

                if (order.TrangThaiDonHang == "DaDoiTra" || order.TrangThaiDonHang == "DaHuy" || order.TrangThaiThanhToan == "HoanTien")
                {
                    return BadRequest(ApiResponse<object>.Fail("Đơn hàng này đã đổi trả hoàn tiền hoặc đã bị hủy, không thể xác nhận thanh toán."));
                }

                await ProcessConfirmPaymentAsync(order);
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(order, "Thanh toán thành công! Người bán đã có thể chuẩn bị hàng cho bạn."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 7. POST: api/orders/confirm-payment-bulk (Xác nhận thanh toán cho nhiều đơn tách theo shop)
        // ==============================================================
        [HttpPost("confirm-payment-bulk")]
        public async Task<IActionResult> ConfirmPaymentBulk([FromBody] BulkPaymentDto model)
        {
            try
            {
                if (model.OrderIds == null || model.OrderIds.Count == 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Danh sách mã đơn hàng không hợp lệ"));
                }

                var currentUserId = GetCurrentUserId();
                bool isAdmin = IsCurrentUserAdmin();

                var orders = await _context.DonHangs
                    .Where(o => model.OrderIds.Contains(o.DonHangId))
                    .ToListAsync();

                if (orders.Count == 0)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy các đơn hàng yêu cầu."));
                }

                // Phòng thủ BOLA / IDOR: Người dùng chỉ được thanh toán cho các đơn hàng của chính mình
                if (!isAdmin)
                {
                    var hasUnauthorized = orders.Any(o => !currentUserId.HasValue || o.NguoiDungId != currentUserId.Value);
                    if (hasUnauthorized)
                    {
                        return StatusCode(403, ApiResponse<object>.Fail("Bạn không có quyền xác nhận thanh toán cho đơn hàng của người khác."));
                    }
                }

                foreach (var order in orders)
                {
                    await ProcessConfirmPaymentAsync(order);
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(orders, $"Đã xác nhận thanh toán thành công cho {orders.Count} đơn hàng!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 8. POST: api/orders/check-cod-eligibility (Kiểm tra tính khả dụng COD của các Shop)
        // ==============================================================
        [HttpPost("check-cod-eligibility")]
        [AllowAnonymous]
        public async Task<IActionResult> CheckCodEligibility([FromBody] CheckCodEligibilityDto model)
        {
            try
            {
                var shopIds = model?.ShopIds?.Distinct().ToList() ?? new List<int>();
                if (!shopIds.Any())
                {
                    return Ok(ApiResponse<object>.Ok(new
                    {
                        canUseCod = true,
                        lockedShops = new List<object>(),
                        message = (string?)null
                    }, "Kiểm tra tính khả dụng COD thành công"));
                }

                var lockedShops = new List<object>();
                foreach (var sId in shopIds)
                {
                    var wallet = await _walletService.GetOrCreateWalletAsync(sId);
                    if (wallet.SoDuKhaDung < -200000m)
                    {
                        var shop = await _context.CuaHangs.FindAsync(sId);
                        lockedShops.Add(new
                        {
                            shopId = sId,
                            shopName = shop?.TenCuaHang ?? $"Shop #{sId}",
                            soDuKhaDung = wallet.SoDuKhaDung,
                            debtAmount = Math.Abs(wallet.SoDuKhaDung)
                        });
                    }
                }

                bool canUseCod = lockedShops.Count == 0;
                string? message = !canUseCod
                    ? $"Đơn hàng có sản phẩm từ gian hàng tạm khóa COD do vượt hạn mức công nợ. Vui lòng chọn phương thức Chuyển khoản VietQR."
                    : null;

                return Ok(ApiResponse<object>.Ok(new
                {
                    canUseCod,
                    lockedShops,
                    message
                }, "Kiểm tra tính khả dụng COD thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi kiểm tra tính khả dụng COD: {ex.Message}"));
            }
        }

        // ==============================================================
        // 9. POST: api/orders/process-expired-payments (Tự động quét & hủy đơn quá hạn thanh toán 48h)
        // ==============================================================
        [HttpPost("process-expired-payments")]
        public async Task<IActionResult> ProcessExpiredPayments()
        {
            try
            {
                var timeoutThreshold = DateTime.Now.AddHours(-48);
                var expiredOrders = await _context.DonHangs
                    .Where(o => o.TrangThaiDonHang != "DaHuy"
                             && o.TrangThaiDonHang != "HoanThanh"
                             && o.TrangThaiDonHang != "DaDoiTra"
                             && o.TrangThaiThanhToan != "DaThanhToan"
                             && o.TrangThaiThanhToan != "HoanTien"
                             && (o.TrangThaiThanhToan == "ChoThanhToan" || o.PhuongThucThanhToan != "COD")
                             && o.NgayDat <= timeoutThreshold)
                    .OrderBy(o => o.NgayDat)
                    .Take(100)
                    .ToListAsync();

                int cancelledCount = 0;
                foreach (var order in expiredOrders)
                {
                    var (success, _) = await _walletService.CancelOrderAndRollbackAsync(
                        order.DonHangId,
                        "Hệ thống",
                        "Hệ thống tự động hủy do đơn hàng quá hạn thanh toán 48 giờ (2 ngày)."
                    );
                    if (success) cancelledCount++;
                }

                return Ok(ApiResponse<object>.Ok(new
                {
                    totalScanned = expiredOrders.Count,
                    cancelledCount,
                    timeoutHours = 48
                }, $"Đã xử lý tự động hủy {cancelledCount} đơn hàng quá hạn thanh toán 48 giờ."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi khi xử lý đơn quá hạn thanh toán: {ex.Message}"));
            }
        }

        /// <summary>
        /// Tiện ích kiểm tra nếu đơn hàng chuyển khoản/QR quá hạn thanh toán 48h thì tự động kích hoạt hủy
        /// </summary>
        private async Task<bool> CheckAndCancelIfPaymentExpiredAsync(DonHang? order)
        {
            if (order == null) return false;
            if (order.TrangThaiDonHang == "DaHuy" || order.TrangThaiDonHang == "HoanThanh" || order.TrangThaiDonHang == "DaDoiTra")
                return false;
            if (order.TrangThaiThanhToan == "DaThanhToan" || order.TrangThaiThanhToan == "HoanTien")
                return false;

            bool isPrepaid = order.TrangThaiThanhToan == "ChoThanhToan" || order.PhuongThucThanhToan != "COD";
            if (isPrepaid && order.NgayDat <= DateTime.Now.AddHours(-48))
            {
                var (success, _) = await _walletService.CancelOrderAndRollbackAsync(
                    order.DonHangId,
                    "Hệ thống",
                    "Hệ thống tự động hủy do đơn hàng quá hạn thanh toán 48 giờ (2 ngày)."
                );
                return success;
            }
            return false;
        }
    }

    public class CheckCodEligibilityDto
    {
        public List<int>? ShopIds { get; set; }
    }

    public class CreateOrderDto
    {
        public int UserId { get; set; } = 0;
        public string? Email { get; set; }
        public int? DiaChiId { get; set; }
        public string TenNguoiNhan { get; set; } = string.Empty;
        public string SoDienThoaiNhan { get; set; } = string.Empty;
        public string DiaChiGiaoHang { get; set; } = string.Empty;
        public string? TinhThanh { get; set; }
        public string? PhuongThucThanhToan { get; set; } = "COD";
        public string? GhiChu { get; set; }
        public int? MaGiamGiaId { get; set; }
        public int? ShopVoucherId { get; set; }
        public List<ShopVoucherApplyDto>? ShopVouchers { get; set; }
        public int? PlatformVoucherId { get; set; }
        public decimal? SoTienGiam { get; set; }
        public List<int>? ItemIds { get; set; }
        public List<DirectOrderItemDto>? DirectItems { get; set; }
    }

    public class ShopVoucherApplyDto
    {
        public int ShopId { get; set; }
        public int VoucherId { get; set; }
    }

    public class DirectOrderItemDto
    {
        public int SanPhamId { get; set; }
        public int? BienTheId { get; set; }
        public int SoLuong { get; set; } = 1;
    }

    public class CancelOrderDto
    {
        public string? LyDo { get; set; }
    }

    public class BulkPaymentDto
    {
        public List<int> OrderIds { get; set; } = new List<int>();
    }
}
