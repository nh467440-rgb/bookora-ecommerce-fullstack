using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/vouchers")]
    [Route("api/magiamgia")]
    public class VoucherController : ControllerBase
    {
        private readonly AppDbContext _context;

        public VoucherController(AppDbContext context)
        {
            _context = context;
        }

        // Thời điểm bắt đầu áp dụng chính sách 1 tài khoản chỉ dùng 1 mã 1 lần: 2026-11-24 18:25:00
        // Các giao dịch phát sinh trước thời điểm này được giữ nguyên.
        private static readonly DateTime VOUCHER_POLICY_CUTOFF_DATE = new DateTime(2026, 11, 24, 18, 25, 0);

        // ==============================================================
        // 1. GET: api/vouchers (Lấy danh sách mã giảm giá đang hoạt động)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetActiveVouchers([FromQuery] int? userId = null)
        {
            try
            {
                var now = DateTime.Now;

                // Xác định userId nếu người dùng gửi qua query hoặc qua JWT token
                int? effectiveUserId = userId;
                if (!effectiveUserId.HasValue && User.Identity?.IsAuthenticated == true)
                {
                    var claimVal = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                    if (int.TryParse(claimVal, out var parsedClaimId))
                    {
                        effectiveUserId = parsedClaimId;
                    }
                }

                // Lấy danh sách các mã giảm giá tài khoản này đã dùng kể từ thời điểm áp dụng chính sách
                var usedVoucherIds = new HashSet<int>();
                if (effectiveUserId.HasValue && effectiveUserId.Value > 0)
                {
                    var usedList = await _context.SuDungMaGiamGias
                        .Where(s => s.NguoiDungId == effectiveUserId.Value && s.ThoiGianSuDung >= VOUCHER_POLICY_CUTOFF_DATE)
                        .Select(s => s.MaGiamGiaId)
                        .Distinct()
                        .ToListAsync();
                    usedVoucherIds = new HashSet<int>(usedList);
                }

                var list = await (from v in _context.MaGiamGias
                                  join c in _context.CuaHangs on v.CuaHangId equals c.CuaHangId into cg
                                  from shop in cg.DefaultIfEmpty()
                                  where v.TrangThai && (v.NgayKetThuc >= now || v.NgayKetThuc == default)
                                  orderby v.DonHangToiThieu
                                  select new
                                  {
                                      v.MaGiamGiaId,
                                      v.CuaHangId,
                                      TenCuaHang = shop != null ? shop.TenCuaHang : (v.CuaHangId != null && v.CuaHangId > 0 ? $"Gian Hàng #{v.CuaHangId}" : "Bookora Toàn Sàn"),
                                      LogoCuaHang = shop != null ? shop.Logo : null,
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
                                      v.NgayTao,
                                      IsToanSan = v.CuaHangId == null || v.CuaHangId <= 0,
                                      IsShopVoucher = v.CuaHangId != null && v.CuaHangId > 0
                                  }).ToListAsync();

                var vouchers = list.Select(v => new
                {
                    v.MaGiamGiaId,
                    v.CuaHangId,
                    v.TenCuaHang,
                    v.LogoCuaHang,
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
                    v.NgayTao,
                    v.IsToanSan,
                    v.IsShopVoucher,
                    DaSuDung = usedVoucherIds.Contains(v.MaGiamGiaId),
                    Note = v.IsShopVoucher
                        ? $"Chỉ áp dụng cho các sản phẩm thuộc Shop {v.TenCuaHang}"
                        : "Áp dụng cho mọi đơn hàng toàn sàn Bookora"
                }).ToList();

                return Ok(ApiResponse<object>.Ok(vouchers, "Lấy danh sách mã giảm giá thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. POST: api/vouchers/apply (U035: Áp dụng mã giảm giá)
        // Phân quyền rõ ràng:
        // - Voucher của Shop (CuaHangId > 0): Chỉ áp dụng cho sản phẩm của Shop đó
        // - Voucher Toàn Sàn (Admin: CuaHangId null hoặc <= 0): Áp dụng cho toàn sàn
        // ==============================================================
        [HttpPost("apply")]
        public async Task<IActionResult> ApplyVoucher([FromBody] ApplyVoucherDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.Code))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập mã giảm giá"));
                }

                var code = model.Code.Trim().ToUpper();
                var voucher = await _context.MaGiamGias
                    .FirstOrDefaultAsync(v => v.MaCode.ToUpper() == code);

                if (voucher == null)
                {
                    return BadRequest(ApiResponse<object>.Fail("Mã giảm giá không tồn tại trên hệ thống"));
                }

                if (!voucher.TrangThai)
                {
                    return BadRequest(ApiResponse<object>.Fail("Mã giảm giá này hiện đang chờ Quản trị viên xét duyệt hoặc đã tạm ngưng"));
                }

                var now = DateTime.Now;
                if (now < voucher.NgayBatDau || (voucher.NgayKetThuc != default && now > voucher.NgayKetThuc))
                {
                    return BadRequest(ApiResponse<object>.Fail("Mã giảm giá đã hết hạn hoặc chưa đến thời gian áp dụng"));
                }

                if (voucher.SoLuotSuDung.HasValue && voucher.SoLuotDaSuDung >= voucher.SoLuotSuDung.Value)
                {
                    return BadRequest(ApiResponse<object>.Fail("Mã giảm giá đã hết lượt sử dụng"));
                }

                // ==============================================================
                // KIỂM TRA: 1 tài khoản chỉ được sử dụng 1 mã 1 lần
                // Áp dụng từ 2026-11-24 18:25:00
                // ==============================================================
                int? effectiveUserId = model.UserId;
                if (!effectiveUserId.HasValue && User.Identity?.IsAuthenticated == true)
                {
                    var claimVal = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                    if (int.TryParse(claimVal, out var parsedClaimId))
                    {
                        effectiveUserId = parsedClaimId;
                    }
                }

                if (effectiveUserId.HasValue && effectiveUserId.Value > 0)
                {
                    bool alreadyUsed = await _context.SuDungMaGiamGias.AnyAsync(s =>
                        s.MaGiamGiaId == voucher.MaGiamGiaId &&
                        s.NguoiDungId == effectiveUserId.Value &&
                        s.ThoiGianSuDung >= VOUCHER_POLICY_CUTOFF_DATE
                    );
                    if (alreadyUsed)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Mã này bạn đã sử dụng"));
                    }
                }

                bool isShopVoucher = voucher.CuaHangId.HasValue && voucher.CuaHangId.Value > 0;
                int targetShopId = voucher.CuaHangId ?? 0;
                string shopName = "Bookora Toàn Sàn";
                decimal applicableAmount = model.CartTotal;

                if (isShopVoucher)
                {
                    var shop = await _context.CuaHangs.FindAsync(targetShopId);
                    shopName = shop?.TenCuaHang ?? $"Gian hàng #{targetShopId}";

                    // Nếu client gửi kèm danh sách sản phẩm giỏ hàng: Kiểm tra tính hợp lệ theo Shop
                    if (model.Items != null && model.Items.Count > 0)
                    {
                        var shopItems = model.Items.Where(i => i.CuaHangId == targetShopId).ToList();
                        if (shopItems.Count == 0)
                        {
                            return BadRequest(ApiResponse<object>.Fail($"Mã giảm giá này do gian hàng \"{shopName}\" phát hành và CHỈ áp dụng cho các sản phẩm của shop này. Đơn hàng của bạn hiện không có truyện nào của {shopName}."));
                        }

                        applicableAmount = shopItems.Sum(i => i.Price * i.Quantity);
                        if (applicableAmount < voucher.DonHangToiThieu)
                        {
                            return BadRequest(ApiResponse<object>.Fail($"Mã của gian hàng \"{shopName}\" yêu cầu tổng tiền mua truyện của shop này đạt tối thiểu {voucher.DonHangToiThieu:N0}đ (hiện tại: {applicableAmount:N0}đ)."));
                        }
                    }
                    else
                    {
                        if (model.CartTotal < voucher.DonHangToiThieu)
                        {
                            return BadRequest(ApiResponse<object>.Fail($"Mã của \"{shopName}\" yêu cầu đơn hàng tối thiểu {voucher.DonHangToiThieu:N0}đ"));
                        }
                    }
                }
                else
                {
                    // Voucher Toàn Sàn của Admin
                    if (model.CartTotal < voucher.DonHangToiThieu)
                    {
                        return BadRequest(ApiResponse<object>.Fail($"Mã ưu đãi toàn sàn yêu cầu đơn hàng tối thiểu {voucher.DonHangToiThieu:N0}đ"));
                    }
                }

                decimal discount = 0;
                bool isFreeship = string.Equals(voucher.LoaiGiamGia, "Freeship", StringComparison.OrdinalIgnoreCase);

                if (isFreeship)
                {
                    decimal ship = model.ShippingFee > 0 ? model.ShippingFee : 20000;
                    discount = voucher.GiaTriGiam > 0 ? Math.Min(ship, voucher.GiaTriGiam) : ship;
                }
                else if (string.Equals(voucher.LoaiGiamGia, "PhanTram", StringComparison.OrdinalIgnoreCase) || voucher.LoaiGiamGia == "%")
                {
                    discount = applicableAmount * (voucher.GiaTriGiam / 100m);
                    if (voucher.GiamToiDa.HasValue && voucher.GiamToiDa.Value > 0 && discount > voucher.GiamToiDa.Value)
                    {
                        discount = voucher.GiamToiDa.Value;
                    }
                }
                else
                {
                    discount = voucher.GiaTriGiam;
                }

                if (!isFreeship && discount > applicableAmount)
                {
                    discount = applicableAmount;
                }

                var responseData = new
                {
                    voucher = new
                    {
                        voucher.MaGiamGiaId,
                        voucher.CuaHangId,
                        TenCuaHang = shopName,
                        voucher.MaCode,
                        voucher.MoTa,
                        voucher.LoaiGiamGia,
                        voucher.GiaTriGiam,
                        voucher.DonHangToiThieu,
                        voucher.GiamToiDa,
                        IsShopVoucher = isShopVoucher,
                        IsToanSan = !isShopVoucher,
                        IsFreeship = isFreeship,
                        Note = isShopVoucher ? $"Chỉ áp dụng cho các sản phẩm thuộc Shop {shopName}" : "Áp dụng cho mọi đơn hàng toàn sàn Bookora"
                    },
                    discountAmount = discount,
                    isShopVoucher,
                    isToanSan = !isShopVoucher,
                    isFreeship,
                    shopId = voucher.CuaHangId,
                    tenCuaHang = shopName,
                    note = isShopVoucher ? $"Chỉ áp dụng cho các sản phẩm thuộc Shop {shopName}" : "Áp dụng cho mọi đơn hàng toàn sàn Bookora",
                    message = isShopVoucher
                        ? $"Đã áp dụng mã Shop \"{shopName}\" ({voucher.MaCode}), giảm {discount:N0}đ tiền truyện của shop!"
                        : (isFreeship
                            ? $"Đã áp dụng mã Miễn Phí Vận Chuyển ({voucher.MaCode}), giảm {discount:N0}đ phí ship!"
                            : $"Đã áp dụng mã Toàn Sàn ({voucher.MaCode}), giảm {discount:N0}đ!")
                };

                return Ok(ApiResponse<object>.Ok(responseData, "Áp dụng mã giảm giá thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class ApplyVoucherDto
    {
        public string Code { get; set; } = string.Empty;
        public int? UserId { get; set; }
        public decimal CartTotal { get; set; }
        public decimal ShippingFee { get; set; } = 20000;
        public List<CartItemInputDto>? Items { get; set; }
    }

    public class CartItemInputDto
    {
        public int SanPhamId { get; set; }
        public int CuaHangId { get; set; }
        public decimal Price { get; set; }
        public int Quantity { get; set; } = 1;
    }
}
