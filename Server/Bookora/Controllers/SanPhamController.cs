using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;
using System.Text;
using System.Globalization;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/products")]
    [Route("api/product")]
    [Route("api/sanpham")]
    public class SanPhamController : ControllerBase
    {
        private readonly AppDbContext _context;

        public SanPhamController(AppDbContext context)
        {
            _context = context;
        }

        private int? GetCurrentUserId()
        {
            var claim = User.FindFirst("userId")?.Value 
                ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst("sub")?.Value;
            if (int.TryParse(claim, out var uid)) return uid;

            if (Request.Headers.TryGetValue("Authorization", out var authHeader))
            {
                var tokenStr = authHeader.ToString().Trim();
                if (tokenStr.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                {
                    tokenStr = tokenStr.Substring("Bearer ".Length).Trim();
                    try
                    {
                        var handler = new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler();
                        if (handler.CanReadToken(tokenStr))
                        {
                            var jwt = handler.ReadJwtToken(tokenStr);
                            var uidClaim = jwt.Claims.FirstOrDefault(c => c.Type == "userId" || c.Type == "nameid" || c.Type == "sub")?.Value;
                            if (int.TryParse(uidClaim, out var parsed)) return parsed;
                        }
                    }
                    catch { }
                }
            }

            return null;
        }

        // Helper: Loại bỏ dấu tiếng Việt để tìm kiếm mờ không dấu (Fuzzy Search)
        public static string RemoveDiacritics(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return string.Empty;
            var normalizedString = text.Normalize(NormalizationForm.FormD);
            var stringBuilder = new StringBuilder();

            foreach (var c in normalizedString)
            {
                var unicodeCategory = CharUnicodeInfo.GetUnicodeCategory(c);
                if (unicodeCategory != UnicodeCategory.NonSpacingMark)
                {
                    stringBuilder.Append(c);
                }
            }

            return stringBuilder.ToString().Normalize(NormalizationForm.FormC)
                .Replace("đ", "d").Replace("Đ", "D");
        }

        // Helper 1: Khử ký tự lặp thừa liền nhau (ví dụ: "connan" -> "conan", "narutto" -> "naruto")
        public static string CollapseRepeatedChars(string s)
        {
            if (string.IsNullOrEmpty(s)) return s;
            var sb = new StringBuilder();
            char prev = '\0';
            foreach (var c in s)
            {
                if (c != prev)
                {
                    sb.Append(c);
                    prev = c;
                }
            }
            return sb.ToString();
        }

        // Helper 2: Khoảng cách chỉnh sửa Damerau-Levenshtein (hỗ trợ thêm, xóa, sửa, hoán vị 2 ký tự kề nhau)
        public static int DamerauLevenshteinDistance(string s, string t)
        {
            if (string.IsNullOrEmpty(s)) return t?.Length ?? 0;
            if (string.IsNullOrEmpty(t)) return s.Length;

            int n = s.Length;
            int m = t.Length;
            var d = new int[n + 1, m + 1];

            for (int i = 0; i <= n; i++) d[i, 0] = i;
            for (int j = 0; j <= m; j++) d[0, j] = j;

            for (int i = 1; i <= n; i++)
            {
                for (int j = 1; j <= m; j++)
                {
                    int cost = (s[i - 1] == t[j - 1]) ? 0 : 1;
                    d[i, j] = Math.Min(
                        Math.Min(d[i - 1, j] + 1, d[i, j - 1] + 1),
                        d[i - 1, j - 1] + cost
                    );

                    // Phép hoán vị hai ký tự kề nhau (Transposition)
                    if (i > 1 && j > 1 && s[i - 1] == t[j - 2] && s[i - 2] == t[j - 1])
                    {
                        d[i, j] = Math.Min(d[i, j], d[i - 2, j - 2] + 1);
                    }
                }
            }
            return d[n, m];
        }

        // Helper 3: Kiểm tra từ khóa có khớp chính xác hoặc gần đúng (Typo Tolerance)
        public static (bool isMatch, bool isExact, string? matchedWord) IsTokenMatchWithTypo(string token, string targetText)
        {
            if (string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(targetText))
                return (false, false, null);

            var cleanToken = token.Trim().ToLower();
            var cleanTarget = targetText.Trim().ToLower();

            // 1. Khớp chính xác hoặc targetText chứa trực tiếp token
            if (cleanTarget.Contains(cleanToken))
            {
                return (true, true, cleanToken);
            }

            // 2. Bước 1: Khử ký tự lặp thừa (Collapsed characters)
            var collapsedToken = CollapseRepeatedChars(cleanToken);
            if (collapsedToken != cleanToken && cleanTarget.Contains(collapsedToken))
            {
                return (true, false, collapsedToken);
            }

            // 3. Bước 2: Khoảng cách Levenshtein (chỉ áp dụng cho từ >= 4 ký tự)
            if (cleanToken.Length < 4)
            {
                return (false, false, null);
            }

            var targetWords = cleanTarget.Split(new[] { ' ', '-', ':', '.', '/', '(', ')', '[', ']', ',', '&', '+', '_', '"', '\'' }, StringSplitOptions.RemoveEmptyEntries);

            // Từ dài 4 - 6 ký tự: sai lệch tối đa 1 ký tự
            // Từ dài >= 7 ký tự: sai lệch tối đa 2 ký tự
            int maxDistance = cleanToken.Length >= 7 ? 2 : 1;

            string? bestMatchedWord = null;
            int minDistance = int.MaxValue;

            foreach (var word in targetWords)
            {
                if (word.Length < 3) continue;

                // So sánh Levenshtein trực tiếp
                int dist = DamerauLevenshteinDistance(cleanToken, word);
                if (dist <= maxDistance && dist < minDistance)
                {
                    minDistance = dist;
                    bestMatchedWord = word;
                }

                // So sánh Levenshtein với phiên bản collapsed
                if (collapsedToken != cleanToken)
                {
                    int distCollapsed = DamerauLevenshteinDistance(collapsedToken, word);
                    if (distCollapsed <= maxDistance && distCollapsed < minDistance)
                    {
                        minDistance = distCollapsed;
                        bestMatchedWord = word;
                    }
                }
            }

            if (bestMatchedWord != null)
            {
                return (true, false, bestMatchedWord);
            }

            return (false, false, null);
        }

        // Helper: Tách từ khóa & nhận diện số tập chính xác (Tokenization & Volume detection)
        public static (List<string> tokens, int? targetVolume, string cleanKeyword) ParseSearchKeyword(string keyword)
        {
            if (string.IsNullOrWhiteSpace(keyword))
                return (new List<string>(), null, string.Empty);

            var raw = keyword.Trim().ToLower();
            var unaccented = RemoveDiacritics(raw);

            int? targetVol = null;

            // Pattern 1: (tap|vol|volume|#)\s*(\d+)
            var volMatch = System.Text.RegularExpressions.Regex.Match(unaccented, @"\b(?:tap|vol|volume|#)\s*(\d+)\b");
            if (volMatch.Success && int.TryParse(volMatch.Groups[1].Value, out int v1))
            {
                targetVol = v1;
            }
            else
            {
                // Pattern 2: Số nguyên đứng cuối từ khóa hoặc sau từ ngữ, ví dụ "conan 1"
                var endNumMatch = System.Text.RegularExpressions.Regex.Match(unaccented, @"\b(\d+)\s*$");
                if (endNumMatch.Success && int.TryParse(endNumMatch.Groups[1].Value, out int v2))
                {
                    targetVol = v2;
                }
            }

            var rawTokens = unaccented.Split(new[] { ' ', '-', ':', '.', '/', '(', ')', '[', ']', ',', '&', '+' }, StringSplitOptions.RemoveEmptyEntries);
            var tokens = new List<string>();
            foreach (var t in rawTokens)
            {
                var cleanToken = t.Trim();
                if (targetVol.HasValue && (cleanToken == "tap" || cleanToken == "vol" || cleanToken == "volume" || cleanToken == targetVol.Value.ToString()))
                {
                    continue;
                }
                if (!string.IsNullOrEmpty(cleanToken) && !tokens.Contains(cleanToken))
                {
                    tokens.Add(cleanToken);
                }
            }

            return (tokens, targetVol, unaccented);
        }

        // Helper: So khớp sản phẩm theo tokens (AND matching với Typo Tolerance) và ranh giới số tập (SoTap Word Boundary)
        public static (bool isMatch, bool allExact, string? suggestedKeyword) MatchesProduct(SanPham s, List<string> tokens, int? targetVolume, string cleanKeyword)
        {
            // Ràng buộc số tập (SoTap) tuyệt đối phải khớp chính xác 100% (không áp dụng fuzzy cho chữ số)
            if (targetVolume.HasValue)
            {
                if (s.SoTap.HasValue)
                {
                    if (s.SoTap.Value != targetVolume.Value)
                        return (false, false, null);
                }
                else
                {
                    var tenUn = RemoveDiacritics((s.TenSanPham ?? "").ToLower());
                    var pattern = $@"\b(?:tap|vol|#)?\s*{targetVolume.Value}\b";
                    if (!System.Text.RegularExpressions.Regex.IsMatch(tenUn, pattern))
                        return (false, false, null);
                }
            }

            if (tokens.Count == 0)
                return (true, true, null);

            var tenSp = RemoveDiacritics((s.TenSanPham ?? "").ToLower());
            var tacGia = RemoveDiacritics((s.TacGia ?? "").ToLower());
            var nxb = RemoveDiacritics((s.NhaXuatBan ?? "").ToLower());
            var isbn = (s.ISBN ?? "").ToLower();
            var tenBo = s.BoTruyen != null ? RemoveDiacritics(s.BoTruyen.TenBo.ToLower()) : "";
            var combinedText = $"{tenSp} {tacGia} {nxb} {isbn} {tenBo}";

            bool allExact = true;
            var correctedTokens = new List<string>();

            foreach (var token in tokens)
            {
                var (matched, exact, matchedWord) = IsTokenMatchWithTypo(token, combinedText);
                if (!matched)
                    return (false, false, null);

                if (!exact)
                {
                    allExact = false;
                    correctedTokens.Add(matchedWord ?? token);
                }
                else
                {
                    correctedTokens.Add(token);
                }
            }

            string? suggestedKeyword = null;
            if (!allExact && correctedTokens.Count > 0)
            {
                suggestedKeyword = string.Join(" ", correctedTokens);
                if (targetVolume.HasValue)
                {
                    suggestedKeyword += $" tập {targetVolume.Value}";
                }
            }

            return (true, allExact, suggestedKeyword);
        }

        // Helper: Chấm điểm liên quan (Relevance Scoring với phân tầng chính xác và gần đúng)
        public static double CalculateRelevanceScore(SanPham s, List<string> tokens, int? targetVolume, string cleanKeyword)
        {
            double score = 0;
            var tenSp = RemoveDiacritics((s.TenSanPham ?? "").ToLower());
            var tenBo = s.BoTruyen != null ? RemoveDiacritics(s.BoTruyen.TenBo.ToLower()) : "";
            var tacGia = RemoveDiacritics((s.TacGia ?? "").ToLower());
            var nxb = RemoveDiacritics((s.NhaXuatBan ?? "").ToLower());

            if (!string.IsNullOrWhiteSpace(cleanKeyword))
            {
                if (tenSp.Contains(cleanKeyword)) score += 100;
                else if (tenSp.StartsWith(cleanKeyword)) score += 50;
                else if (tenBo.Contains(cleanKeyword)) score += 40;
                else
                {
                    var (pMatch, pExact, _) = IsTokenMatchWithTypo(cleanKeyword, tenSp);
                    if (pMatch) score += pExact ? 80 : 60; // Gần đúng do sửa lỗi chính tả
                }
            }

            if (targetVolume.HasValue && s.SoTap.HasValue && s.SoTap.Value == targetVolume.Value)
            {
                score += 40;
            }

            foreach (var token in tokens)
            {
                var (tMatchName, tExactName, _) = IsTokenMatchWithTypo(token, tenSp);
                if (tMatchName)
                {
                    score += tExactName ? 20 : 12;
                }

                var (tMatchSeries, tExactSeries, _) = IsTokenMatchWithTypo(token, tenBo);
                if (tMatchSeries)
                {
                    score += tExactSeries ? 15 : 9;
                }

                var (tMatchAuthor, tExactAuthor, _) = IsTokenMatchWithTypo(token, tacGia);
                if (tMatchAuthor)
                {
                    score += tExactAuthor ? 10 : 6;
                }

                var (tMatchNxb, tExactNxb, _) = IsTokenMatchWithTypo(token, nxb);
                if (tMatchNxb)
                {
                    score += tExactNxb ? 5 : 3;
                }
            }

            score += Math.Min(s.SoLuongDaBan * 1.5, 30);
            return score;
        }

        // ==============================================================
        // 1. GET: api/products & api/sanpham (Tìm kiếm nâng cao, Lọc đa tiêu chí, Sắp xếp)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetProducts(
            [FromQuery] string? search = null,
            [FromQuery] string? keyword = null,
            [FromQuery] int? categoryId = null,
            [FromQuery] int? danhMucId = null,
            [FromQuery] string? tinhTrang = null,
            [FromQuery] decimal? minPrice = null,
            [FromQuery] decimal? maxPrice = null,
            [FromQuery] string? age = null,
            [FromQuery] string? doTuoi = null,
            [FromQuery] string? hinhThucBia = null,
            [FromQuery] string? hinhThuc = null,
            [FromQuery] string? phienBan = null,
            [FromQuery] string? sort = null,
            [FromQuery] string? sortBy = null,
            [FromQuery] bool? isPromo = null,
            [FromQuery] int? limit = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 20)
        {
            try
            {
                var effectiveKeyword = !string.IsNullOrWhiteSpace(keyword) ? keyword.Trim() : search?.Trim();
                var effectiveCatId = categoryId ?? danhMucId;
                var effectiveAge = !string.IsNullOrWhiteSpace(doTuoi) ? doTuoi.Trim() : age?.Trim();
                var effectiveFormat = !string.IsNullOrWhiteSpace(hinhThucBia) ? hinhThucBia.Trim() : hinhThuc?.Trim();
                var rawSort = !string.IsNullOrWhiteSpace(sortBy) ? sortBy.Trim() : sort?.Trim();
                var effectiveSort = (!string.IsNullOrWhiteSpace(rawSort) ? rawSort.ToLower() : (!string.IsNullOrWhiteSpace(effectiveKeyword) ? "relevance" : "newest"));

                var query = _context.SanPhams
                    .Include(s => s.CuaHang)
                    .Include(s => s.DanhMuc)
                    .Include(s => s.BoTruyen)
                    .Where(s => s.TrangThaiHoatDong 
                             && (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "HoatDong" || s.TrangThai == "Active" || s.TrangThai == "DangBan")
                             && s.CuaHang != null && s.CuaHang.TrangThai
                             && s.SoLuongTon > 0);

                // Lọc theo danh mục
                if (effectiveCatId.HasValue && effectiveCatId.Value > 0)
                {
                    query = query.Where(s => s.DanhMucId == effectiveCatId.Value);
                }

                // Lọc theo tình trạng sách (Mới 100% nguyên seal / Sách cũ sưu tầm 95% / Sách cũ 90%)
                if (!string.IsNullOrWhiteSpace(tinhTrang))
                {
                    var tt = tinhTrang.Trim().ToLower();
                    query = query.Where(s => s.TinhTrang != null && s.TinhTrang.ToLower().Contains(tt));
                }

                // Lọc theo hình thức bìa / phân loại
                if (!string.IsNullOrWhiteSpace(effectiveFormat))
                {
                    var htb = effectiveFormat.ToLower();
                    query = query.Where(s => (s.HinhThuc != null && s.HinhThuc.ToLower().Contains(htb)) ||
                                             (s.PhienBan != null && s.PhienBan.ToLower().Contains(htb)));
                }

                // Lọc theo phân loại phiên bản
                if (!string.IsNullOrWhiteSpace(phienBan))
                {
                    var pb = phienBan.Trim().ToLower();
                    query = query.Where(s => s.PhienBan != null && s.PhienBan.ToLower().Contains(pb));
                }

                // Lọc theo độ tuổi
                if (!string.IsNullOrWhiteSpace(effectiveAge))
                {
                    query = query.Where(s => s.DoTuoi == effectiveAge);
                }

                // Lọc theo khoảng giá
                if (minPrice.HasValue && minPrice.Value > 0)
                {
                    query = query.Where(s => (s.GiaKhuyenMai ?? s.Gia) >= minPrice.Value);
                }
                if (maxPrice.HasValue && maxPrice.Value > 0)
                {
                    query = query.Where(s => (s.GiaKhuyenMai ?? s.Gia) <= maxPrice.Value);
                }

                // Lọc truyện khuyến mãi (U014)
                if (isPromo.HasValue && isPromo.Value)
                {
                    query = query.Where(s => s.GiaKhuyenMai.HasValue && s.GiaKhuyenMai.Value < s.Gia);
                }

                // Lọc truyện bán chạy có lượt bán thực tế > 0 khi xem Best Sellers
                if (effectiveSort == "bestseller" || effectiveSort == "daban")
                {
                    query = query.Where(s => s.SoLuongDaBan > 0);
                }

                List<SanPham> list;

                // Xử lý tìm kiếm thông minh Tokenization & AND Matching & SoTap (hỗ trợ Typo Tolerance)
                string? globalSuggestedKeyword = null;
                if (!string.IsNullOrWhiteSpace(effectiveKeyword))
                {
                    var (tokens, targetVolume, cleanKeyword) = ParseSearchKeyword(effectiveKeyword);
                    var candidates = await query.ToListAsync();

                    var matchedInfo = candidates
                        .Select(s => new { Product = s, Check = MatchesProduct(s, tokens, targetVolume, cleanKeyword) })
                        .Where(x => x.Check.isMatch)
                        .ToList();

                    // Xác định từ khóa gợi ý nếu có sửa lỗi chính tả
                    var typoItems = matchedInfo.Where(x => !x.Check.allExact && !string.IsNullOrWhiteSpace(x.Check.suggestedKeyword)).ToList();
                    if (typoItems.Count > 0)
                    {
                        globalSuggestedKeyword = typoItems
                            .GroupBy(x => x.Check.suggestedKeyword)
                            .OrderByDescending(g => g.Count())
                            .Select(g => g.Key)
                            .FirstOrDefault();
                    }

                    var matched = matchedInfo.Select(x => x.Product).ToList();

                    // Sắp xếp
                    if (effectiveSort == "relevance" || effectiveSort == "lien_quan" || effectiveSort == "rel")
                    {
                        list = matched
                            .OrderByDescending(s => CalculateRelevanceScore(s, tokens, targetVolume, cleanKeyword))
                            .ThenByDescending(s => s.SoLuongDaBan)
                            .ThenByDescending(s => s.NgayTao)
                            .ToList();
                    }
                    else if (effectiveSort == "bestseller" || effectiveSort == "daban")
                    {
                        list = matched.OrderByDescending(s => s.SoLuongDaBan).ToList();
                    }
                    else if (effectiveSort == "price_asc" || effectiveSort == "priceasc" || effectiveSort == "gia_tang")
                    {
                        list = matched.OrderBy(s => s.GiaKhuyenMai ?? s.Gia).ToList();
                    }
                    else if (effectiveSort == "price_desc" || effectiveSort == "pricedesc" || effectiveSort == "gia_giam")
                    {
                        list = matched.OrderByDescending(s => s.GiaKhuyenMai ?? s.Gia).ToList();
                    }
                    else
                    {
                        list = matched.OrderByDescending(s => s.NgayTao).ToList();
                    }
                }
                else
                {
                    // Khi không có từ khóa tìm kiếm: Sắp xếp thông thường
                    query = effectiveSort switch
                    {
                        "bestseller" or "daban" => query.OrderByDescending(s => s.SoLuongDaBan),
                        "price_asc" or "priceasc" or "gia_tang" => query.OrderBy(s => s.GiaKhuyenMai ?? s.Gia),
                        "price_desc" or "pricedesc" or "gia_giam" => query.OrderByDescending(s => s.GiaKhuyenMai ?? s.Gia),
                        _ => query.OrderByDescending(s => s.NgayTao) // newest mặc định
                    };
                    list = await query.ToListAsync();
                }

                if (limit.HasValue && limit.Value > 0)
                {
                    list = list.Take(limit.Value).ToList();
                }
                var sanPhamIds = list.Select(s => s.SanPhamId).ToList();

                // Lấy điểm đánh giá trung bình và số lượng đánh giá thực tế từ bảng DanhGia
                var reviewStats = await _context.DanhGias
                    .Where(d => sanPhamIds.Contains(d.SanPhamId) && d.TrangThai == 1)
                    .GroupBy(d => d.SanPhamId)
                    .Select(g => new
                    {
                        SanPhamId = g.Key,
                        DiemDanhGia = Math.Round(g.Average(x => (double)x.SoSao), 1),
                        TongDanhGia = g.Count()
                    })
                    .ToDictionaryAsync(x => x.SanPhamId);

                // Lấy ảnh chính cho mỗi sản phẩm
                var rawImages = await _context.HinhAnhSanPhams
                    .Where(h => sanPhamIds.Contains(h.SanPhamId))
                    .ToListAsync();

                var mainImages = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

                // Lấy danh sách biến thể / phân loại cho các sản phẩm
                var rawVariants = await _context.BienTheSanPhams
                    .Where(b => sanPhamIds.Contains(b.SanPhamId) && b.TrangThai)
                    .OrderBy(b => b.BienTheId)
                    .Select(b => new
                    {
                        b.BienTheId,
                        b.SanPhamId,
                        b.TenNhom1,
                        b.GiaTri1,
                        b.TenNhom2,
                        b.GiaTri2,
                        b.SKU,
                        b.ISBN,
                        b.Gia,
                        b.GiaKhuyenMai,
                        b.SoLuongTon,
                        b.SoLuongDaBan,
                        b.HinhAnh,
                        b.KhoiLuong,
                        b.GhiChuTinhTrang,
                        b.TrangThai
                    })
                    .ToListAsync();

                var variantsByProduct = rawVariants
                    .GroupBy(b => b.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.Cast<object>().ToList());

                // Map sang format DTO chuẩn có HinhAnhChinh & TenCuaHang
                var result = list.Select(s => new
                {
                    s.SanPhamId,
                    s.CuaHangId,
                    TenCuaHang = s.CuaHang != null ? s.CuaHang.TenCuaHang : "Bookora",
                    TinhThanhCuaHang = s.CuaHang != null ? s.CuaHang.TinhThanh : null,
                    s.DanhMucId,
                    TenDanhMuc = s.DanhMuc != null ? s.DanhMuc.TenDanhMuc : "Truyện Tranh",
                    s.TenSanPham,
                    s.TacGia,
                    s.NhaXuatBan,
                    s.ISBN,
                    s.SoTap,
                    s.MoTa,
                    s.Gia,
                    s.GiaKhuyenMai,
                    s.SoLuongTon,
                    s.SoLuongDaBan,
                    DiemDanhGia = reviewStats.ContainsKey(s.SanPhamId) ? reviewStats[s.SanPhamId].DiemDanhGia : 0.0,
                    TongDanhGia = reviewStats.ContainsKey(s.SanPhamId) ? reviewStats[s.SanPhamId].TongDanhGia : 0,
                    s.DoTuoi,
                    s.NgonNgu,
                    s.HinhThuc,
                    s.TinhTrang,
                    s.GhiChuTinhTrang,
                    s.PhienBan,
                    s.TenNhomPhanLoai1,
                    s.TenNhomPhanLoai2,
                    BienTheSanPhams = variantsByProduct.ContainsKey(s.SanPhamId) ? variantsByProduct[s.SanPhamId] : new List<object>(),
                    s.KhoiLuong,
                    s.KichThuoc,
                    s.TrangThai,
                    s.TrangThaiHoatDong,
                    s.NgayTao,
                    HinhAnhChinh = mainImages.ContainsKey(s.SanPhamId)
                        ? mainImages[s.SanPhamId]
                        : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80",
                    SuggestedKeyword = globalSuggestedKeyword
                }).ToList();

                return Ok(ApiResponse<object>.Ok(result, "Lấy danh sách truyện thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 1.1 GET: api/products/related-shops & api/sanpham/related-shops
        // Tìm gian hàng liên quan từ CSDL: Khớp tên shop, mô tả hoặc có sản phẩm khớp từ khóa
        // ==============================================================
        [HttpGet("related-shops")]
        public async Task<IActionResult> GetRelatedShops([FromQuery] string? keyword = null, [FromQuery] string? search = null)
        {
            try
            {
                var rawKeyword = !string.IsNullOrWhiteSpace(keyword) ? keyword.Trim() : search?.Trim();
                if (string.IsNullOrWhiteSpace(rawKeyword))
                {
                    // Khi không có từ khóa tìm kiếm: Bỏ khối Shop (trả về danh sách rỗng theo yêu cầu)
                    return Ok(ApiResponse<object>.Ok(new List<object>(), "Không có từ khóa tìm kiếm"));
                }

                var (tokens, targetVolume, cleanKeyword) = ParseSearchKeyword(rawKeyword);

                var activeShops = await _context.CuaHangs
                    .Where(c => c.TrangThai)
                    .ToListAsync();

                if (activeShops.Count == 0)
                {
                    return Ok(ApiResponse<object>.Ok(new List<object>(), "Không có gian hàng nào đang hoạt động"));
                }

                var activeShopIds = activeShops.Select(c => c.CuaHangId).ToList();

                // Lấy tất cả sản phẩm đang bán của các gian hàng đang hoạt động
                var allApprovedProducts = await _context.SanPhams
                    .Include(s => s.BoTruyen)
                    .Where(s => activeShopIds.Contains(s.CuaHangId)
                             && s.TrangThaiHoatDong
                             && (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "HoatDong" || s.TrangThai == "Active" || s.TrangThai == "DangBan")
                             && s.SoLuongTon > 0)
                    .ToListAsync();

                var allProdIds = allApprovedProducts.Select(p => p.SanPhamId).ToList();

                // Ảnh chính của sản phẩm
                var rawImages = await _context.HinhAnhSanPhams
                    .Where(h => allProdIds.Contains(h.SanPhamId))
                    .ToListAsync();

                var mainImages = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

                // Điểm đánh giá thực tế từ bảng DanhGia
                var reviewStats = await _context.DanhGias
                    .Where(d => allProdIds.Contains(d.SanPhamId) && d.TrangThai == 1)
                    .GroupBy(d => d.SanPhamId)
                    .Select(g => new
                    {
                        SanPhamId = g.Key,
                        AvgStars = g.Average(x => (double)x.SoSao),
                        Count = g.Count()
                    })
                    .ToDictionaryAsync(x => x.SanPhamId);

                var relatedShops = new List<dynamic>();

                foreach (var shop in activeShops)
                {
                    var tenShopUn = RemoveDiacritics(shop.TenCuaHang.ToLower());
                    var moTaShopUn = RemoveDiacritics((shop.MoTa ?? "").ToLower());

                    bool shopMatchesDirectly = (tokens.Count > 0 && tokens.All(t => 
                        IsTokenMatchWithTypo(t, tenShopUn).isMatch || 
                        IsTokenMatchWithTypo(t, moTaShopUn).isMatch
                    )) || (!string.IsNullOrEmpty(cleanKeyword) && (
                        IsTokenMatchWithTypo(cleanKeyword, tenShopUn).isMatch || 
                        IsTokenMatchWithTypo(cleanKeyword, moTaShopUn).isMatch
                    ));

                    var prodsOfShop = allApprovedProducts.Where(p => p.CuaHangId == shop.CuaHangId).ToList();
                    var matchedProds = prodsOfShop
                        .Where(p => MatchesProduct(p, tokens, targetVolume, cleanKeyword).isMatch)
                        .OrderByDescending(p => CalculateRelevanceScore(p, tokens, targetVolume, cleanKeyword))
                        .ThenByDescending(p => p.SoLuongDaBan)
                        .ToList();

                    // Chỉ hiển thị shop nếu tên shop/mô tả khớp hoặc shop có sản phẩm khớp từ khóa tìm kiếm
                    if (shopMatchesDirectly || matchedProds.Count > 0)
                    {
                        var topProdsSource = matchedProds.Count > 0 
                            ? matchedProds.Take(4).ToList() 
                            : prodsOfShop.OrderByDescending(p => p.SoLuongDaBan).Take(4).ToList();

                        var topProducts = topProdsSource.Select(p => new
                        {
                            p.SanPhamId,
                            p.TenSanPham,
                            Gia = p.Gia,
                            GiaKhuyenMai = p.GiaKhuyenMai,
                            GiaHienThi = p.GiaKhuyenMai ?? p.Gia,
                            p.SoLuongDaBan,
                            p.SoLuongTon,
                            HinhAnhChinh = mainImages.ContainsKey(p.SanPhamId)
                                ? mainImages[p.SanPhamId]
                                : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80"
                        }).ToList();

                        // Điểm đánh giá trung bình thực tế của gian hàng từ bảng DanhGia
                        var shopReviews = prodsOfShop
                            .Where(p => reviewStats.ContainsKey(p.SanPhamId))
                            .Select(p => reviewStats[p.SanPhamId])
                            .ToList();

                        double avgStars = shopReviews.Count > 0 
                            ? Math.Round(shopReviews.Average(r => r.AvgStars), 1) 
                            : 0.0;
                        int totalReviews = shopReviews.Sum(r => r.Count);

                        int totalProducts = prodsOfShop.Count;
                        int totalSold = prodsOfShop.Sum(p => p.SoLuongDaBan);

                        double relevanceScore = (shopMatchesDirectly ? 100 : 0) + (matchedProds.Count * 25) + totalSold;

                        relatedShops.Add(new
                        {
                            CuaHangId = shop.CuaHangId,
                            TenCuaHang = shop.TenCuaHang,
                            Logo = !string.IsNullOrWhiteSpace(shop.Logo) ? shop.Logo : null,
                            DiaChi = shop.DiaChi,
                            TinhThanh = !string.IsNullOrWhiteSpace(shop.TinhThanh) ? shop.TinhThanh : "Toàn quốc",
                            MoTa = shop.MoTa,
                            TongSanPham = totalProducts,
                            TongDaBan = totalSold,
                            DiemDanhGia = avgStars,
                            TongDanhGia = totalReviews,
                            SoLuongKhop = matchedProds.Count,
                            TopProducts = topProducts,
                            Relevance = relevanceScore
                        });
                    }
                }

                // Sắp xếp các Shop: Khớp nhất & Bán chạy nhất lên đầu
                var sortedShops = relatedShops
                    .OrderByDescending(s => (double)s.Relevance)
                    .ThenByDescending(s => (int)s.TongDaBan)
                    .ToList();

                return Ok(ApiResponse<object>.Ok(sortedShops, "Lấy danh sách gian hàng liên quan thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi lấy gian hàng liên quan: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. GET: api/products/search-suggest & api/sanpham/search-suggest
        // Gợi ý tìm kiếm tức thì đa nhóm: Bộ truyện, Shop và Truyện gợi ý nhanh (tối đa 5 cuốn)
        // ==============================================================
        [HttpGet("search-suggest")]
        public async Task<IActionResult> SearchSuggest([FromQuery] string? keyword, [FromQuery] int? shopId = null)
        {
            try
            {
                var raw = (keyword ?? "").Trim();
                if (string.IsNullOrWhiteSpace(raw))
                {
                    return Ok(ApiResponse<object>.Ok(new
                    {
                        suggestedKeyword = (string?)null,
                        series = new List<object>(),
                        shops = new List<object>(),
                        products = new List<object>()
                    }, "Từ khóa trống"));
                }

                var (tokens, targetVolume, cleanKeyword) = ParseSearchKeyword(raw);

                // 1. Tải danh sách sản phẩm (lọc theo shopId nếu được truyền vào)
                var approvedProductsQuery = _context.SanPhams
                    .Include(s => s.CuaHang)
                    .Include(s => s.BoTruyen)
                    .Where(s => s.TrangThaiHoatDong 
                             && (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "HoatDong" || s.TrangThai == "Active" || s.TrangThai == "DangBan")
                             && s.SoLuongTon > 0);

                if (shopId.HasValue && shopId.Value > 0)
                {
                    approvedProductsQuery = approvedProductsQuery.Where(s => s.CuaHangId == shopId.Value);
                }

                var approvedProducts = await approvedProductsQuery.ToListAsync();

                // 2. Gợi ý Bộ truyện (Series) sử dụng IsTokenMatchWithTypo
                var seriesQuery = _context.BoTruyens.AsQueryable();
                if (shopId.HasValue && shopId.Value > 0)
                {
                    var shopSeriesIds = approvedProducts
                        .Where(p => p.BoTruyenId.HasValue)
                        .Select(p => p.BoTruyenId!.Value)
                        .Distinct()
                        .ToList();
                    seriesQuery = seriesQuery.Where(b => shopSeriesIds.Contains(b.BoTruyenId));
                }

                var allSeries = await seriesQuery
                    .OrderBy(b => b.TenBo)
                    .Take(100)
                    .ToListAsync();

                var matchedSeries = allSeries.Where(b =>
                {
                    var tbUn = RemoveDiacritics(b.TenBo.ToLower());
                    var tgUn = RemoveDiacritics((b.TacGiaMacDinh ?? "").ToLower());

                    return (tokens.Count > 0 && tokens.All(t => 
                        IsTokenMatchWithTypo(t, tbUn).isMatch || 
                        IsTokenMatchWithTypo(t, tgUn).isMatch
                    )) || IsTokenMatchWithTypo(cleanKeyword, tbUn).isMatch;
                })
                .Take(4)
                .Select(b => new
                {
                    b.BoTruyenId,
                    b.TenBo,
                    TacGia = b.TacGiaMacDinh,
                    NhaXuatBan = b.NhaXuatBanMacDinh,
                    TongSoTap = b.TongSoTap
                })
                .ToList();

                // 3. Gợi ý Shop / Gian hàng (chỉ tìm khi tìm kiếm toàn sàn, nếu đã ở trong trang shop thì bỏ qua)
                var matchedShops = new List<object>();
                if (!shopId.HasValue || shopId.Value <= 0)
                {
                    var allShops = await _context.CuaHangs
                        .Where(c => c.TrangThai)
                        .ToListAsync();

                    matchedShops = allShops.Where(c =>
                    {
                        var tenUn = RemoveDiacritics(c.TenCuaHang.ToLower());
                        var moTaUn = RemoveDiacritics((c.MoTa ?? "").ToLower());

                        return (tokens.Count > 0 && tokens.All(t => 
                            IsTokenMatchWithTypo(t, tenUn).isMatch || 
                            IsTokenMatchWithTypo(t, moTaUn).isMatch
                        )) || IsTokenMatchWithTypo(cleanKeyword, tenUn).isMatch;
                    })
                    .Take(3)
                    .Select(c => (object)new
                    {
                        c.CuaHangId,
                        c.TenCuaHang,
                        c.Logo,
                        c.DiaChi,
                        c.SoDienThoai
                    })
                    .ToList();
                }

                // 4. Gợi ý Truyện nhanh (tối đa 5 cuốn) sử dụng MatchesProduct & Typo Tolerance
                var matchedProductInfos = approvedProducts
                    .Select(s => new { Product = s, Check = MatchesProduct(s, tokens, targetVolume, cleanKeyword) })
                    .Where(x => x.Check.isMatch)
                    .OrderByDescending(x => CalculateRelevanceScore(x.Product, tokens, targetVolume, cleanKeyword))
                    .ThenByDescending(x => x.Product.SoLuongDaBan)
                    .Take(5)
                    .ToList();

                var matchedProducts = matchedProductInfos.Select(x => x.Product).ToList();

                // Xác định từ khóa sửa lỗi chính tả nếu có
                string? suggestedKeyword = null;
                var typoSeries = matchedSeries.FirstOrDefault();
                if (typoSeries != null && !cleanKeyword.Contains(RemoveDiacritics(typoSeries.TenBo.ToLower())))
                {
                    suggestedKeyword = typoSeries.TenBo;
                }
                else
                {
                    var typoItem = matchedProductInfos.FirstOrDefault(x => !x.Check.allExact && !string.IsNullOrWhiteSpace(x.Check.suggestedKeyword));
                    if (typoItem != null)
                    {
                        suggestedKeyword = typoItem.Check.suggestedKeyword;
                    }
                }

                var prodIds = matchedProducts.Select(p => p.SanPhamId).ToList();
                var rawImages = await _context.HinhAnhSanPhams
                    .Where(h => prodIds.Contains(h.SanPhamId))
                    .ToListAsync();

                var mainImages = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

                var productResult = matchedProducts.Select(s => new
                {
                    s.SanPhamId,
                    s.TenSanPham,
                    s.TacGia,
                    s.SoTap,
                    s.BoTruyenId,
                    TenBo = s.BoTruyen != null ? s.BoTruyen.TenBo : null,
                    s.TinhTrang,
                    s.PhienBan,
                    Gia = s.Gia,
                    GiaKhuyenMai = s.GiaKhuyenMai,
                    GiaHienThi = s.GiaKhuyenMai ?? s.Gia,
                    s.SoLuongTon,
                    TenCuaHang = s.CuaHang != null ? s.CuaHang.TenCuaHang : "Bookora",
                    s.CuaHangId,
                    HinhAnhChinh = mainImages.ContainsKey(s.SanPhamId)
                        ? mainImages[s.SanPhamId]
                        : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80"
                }).ToList();

                return Ok(ApiResponse<object>.Ok(new
                {
                    suggestedKeyword,
                    series = matchedSeries,
                    shops = matchedShops,
                    products = productResult
                }, "Lấy gợi ý tìm kiếm thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ gợi ý tìm kiếm: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. GET: api/products/{id} (Chi tiết truyện - U018, U021, U022)
        // ==============================================================
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetProductById(int id)
        {
            try
            {
                var product = await _context.SanPhams
                    .Include(s => s.CuaHang)
                    .Include(s => s.DanhMuc)
                    .Include(s => s.BoTruyen)
                    .FirstOrDefaultAsync(s => s.SanPhamId == id);

                if (product == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy truyện này"));
                }

                // Kiểm tra trạng thái hoạt động của tác phẩm & gian hàng
                bool isApproved = product.TrangThaiHoatDong && (product.TrangThai == "Approved" || product.TrangThai == "DaDuyet" || product.TrangThai == "DangBan");
                bool isShopActive = product.CuaHang != null && product.CuaHang.TrangThai;

                if (!isApproved || !isShopActive)
                {
                    // Cho phép Chủ gian hàng hoặc Quản trị viên (Admin) xem trước (preview)
                    var currentUserId = GetCurrentUserId();
                    bool isOwner = currentUserId.HasValue && product.CuaHang != null && product.CuaHang.NguoiBanId == currentUserId.Value;
                    bool isAdmin = User.IsInRole("Admin") || (User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value == "Admin");

                    if (!isOwner && !isAdmin)
                    {
                        return NotFound(ApiResponse<object>.Fail("Tác phẩm này hiện đang tạm ngừng kinh doanh hoặc đang chờ phê duyệt."));
                    }
                }

                // Lấy toàn bộ danh sách các tập khác trong cùng bộ truyện (nếu có BoTruyenId)
                object volumes = new List<object>();
                if (product.BoTruyenId.HasValue)
                {
                    volumes = await _context.SanPhams
                        .Where(s => s.BoTruyenId == product.BoTruyenId.Value && s.TrangThaiHoatDong)
                        .OrderBy(s => s.SoTap ?? 9999)
                        .ThenBy(s => s.SanPhamId)
                        .Select(s => new
                        {
                            s.SanPhamId,
                            s.TenSanPham,
                            s.SoTap,
                            s.Gia,
                            s.GiaKhuyenMai,
                            s.SoLuongTon,
                            HinhAnhChinh = _context.HinhAnhSanPhams
                                .Where(h => h.SanPhamId == s.SanPhamId)
                                .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                                .Select(h => h.DuongDanAnh)
                                .FirstOrDefault() ?? "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500"
                        })
                        .ToListAsync();
                }

                // Lấy danh sách biến thể / phân loại sản phẩm (Shopee 2 tầng)
                var variants = await _context.BienTheSanPhams
                    .Where(b => b.SanPhamId == id && b.TrangThai)
                    .OrderBy(b => b.BienTheId)
                    .Select(b => new
                    {
                        b.BienTheId,
                        b.SanPhamId,
                        b.TenNhom1,
                        b.GiaTri1,
                        b.TenNhom2,
                        b.GiaTri2,
                        b.SKU,
                        b.ISBN,
                        b.Gia,
                        b.GiaKhuyenMai,
                        b.SoLuongTon,
                        b.SoLuongDaBan,
                        b.HinhAnh,
                        b.KhoiLuong,
                        b.GhiChuTinhTrang,
                        b.TrangThai
                    })
                    .ToListAsync();

                // Lấy toàn bộ danh sách hình ảnh
                var images = await _context.HinhAnhSanPhams
                    .Where(h => h.SanPhamId == id)
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .Select(h => new
                    {
                        h.HinhAnhId,
                        h.DuongDanAnh,
                        h.LaAnhChinh,
                        h.ThuTuHienThi
                    })
                    .ToListAsync();

                var mainImage = images.FirstOrDefault(h => h.LaAnhChinh)?.DuongDanAnh
                    ?? images.FirstOrDefault()?.DuongDanAnh
                    ?? "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80";

                // Lấy đánh giá của sản phẩm (U021)
                var reviews = await (from dg in _context.DanhGias
                                     join u in _context.NguoiDungs on dg.NguoiDungId equals u.NguoiDungId
                                     join c in _context.ChiTietDonHangs on dg.ChiTietDonHangId equals c.ChiTietDonHangId into cg
                                     from ct in cg.DefaultIfEmpty()
                                     where dg.SanPhamId == id && dg.TrangThai == 1
                                     orderby dg.NgayTao descending
                                     select new
                                     {
                                         dg.DanhGiaId,
                                         dg.SanPhamId,
                                         dg.NguoiDungId,
                                         TenNguoiDung = u.HoTen,
                                         AnhDaiDien = u.AnhDaiDien,
                                         dg.SoSao,
                                         dg.NoiDung,
                                         dg.PhanHoiNguoiBan,
                                         TenBienThe = ct != null ? ct.TenBienThe : null,
                                         dg.NgayTao
                                     }).ToListAsync();

                // Bình luận công khai đã được chuyển sang Chat trực tiếp 1-1 với Shop (Shopee style)
                var comments = new List<object>();

                // Lấy 4 truyện liên quan cùng danh mục (U022)
                var relatedProducts = await _context.SanPhams
                    .Where(s => s.DanhMucId == product.DanhMucId && s.SanPhamId != id && s.TrangThaiHoatDong && (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "DangBan") && s.SoLuongTon > 0)
                    .Take(4)
                    .Select(s => new
                    {
                        s.SanPhamId,
                        s.TenSanPham,
                        s.Gia,
                        s.GiaKhuyenMai,
                        s.SoLuongDaBan,
                        HinhAnhChinh = _context.HinhAnhSanPhams
                            .Where(h => h.SanPhamId == s.SanPhamId)
                            .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                            .Select(h => h.DuongDanAnh)
                            .FirstOrDefault() ?? "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80"
                    })
                    .ToListAsync();

                var effectiveShop = product.CuaHang;
                if (effectiveShop == null && product.CuaHangId > 0)
                {
                    effectiveShop = await _context.CuaHangs.FindAsync(product.CuaHangId);
                }

                // Thống kê thật của shop từ DB
                var shopProductCount = effectiveShop != null
                    ? await _context.SanPhams.CountAsync(s => s.CuaHangId == effectiveShop.CuaHangId && s.TrangThaiHoatDong && (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "DangBan"))
                    : 0;

                var shopReviewQuery = from dg in _context.DanhGias
                                      join s in _context.SanPhams on dg.SanPhamId equals s.SanPhamId
                                      where effectiveShop != null && s.CuaHangId == effectiveShop.CuaHangId && dg.TrangThai == 1
                                      select (double)dg.SoSao;

                var shopReviewCount = await shopReviewQuery.CountAsync();
                var shopRatingAvg = shopReviewCount > 0 ? await shopReviewQuery.AverageAsync() : 0.0;

                // Top sản phẩm bán chạy của shop (dữ liệu thật)
                object topShopProducts = new List<object>();
                if (effectiveShop != null)
                {
                    topShopProducts = await _context.SanPhams
                        .Where(s => s.CuaHangId == effectiveShop.CuaHangId && s.SanPhamId != id && s.TrangThaiHoatDong && (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "DangBan"))
                        .OrderByDescending(s => s.SoLuongDaBan)
                        .ThenByDescending(s => s.SanPhamId)
                        .Take(6)
                        .Select(s => new
                        {
                            s.SanPhamId,
                            s.TenSanPham,
                            s.Gia,
                            s.GiaKhuyenMai,
                            s.SoLuongDaBan,
                            HinhAnhChinh = _context.HinhAnhSanPhams
                                .Where(h => h.SanPhamId == s.SanPhamId)
                                .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                                .Select(h => h.DuongDanAnh)
                                .FirstOrDefault() ?? "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80"
                        })
                        .ToListAsync();
                }

                var responseData = new
                {
                    product.SanPhamId,
                    CuaHangId = effectiveShop?.CuaHangId ?? product.CuaHangId,
                    TenCuaHang = effectiveShop?.TenCuaHang ?? product.CuaHang?.TenCuaHang ?? "Bookora Mall",
                    CuaHang = effectiveShop != null ? new
                    {
                        effectiveShop.CuaHangId,
                        effectiveShop.TenCuaHang,
                        effectiveShop.Logo,
                        effectiveShop.MoTa,
                        effectiveShop.DiaChi,
                        effectiveShop.SoDienThoai,
                        effectiveShop.TinhThanh,
                        effectiveShop.QuanHuyen,
                        effectiveShop.PhuongXa,
                        effectiveShop.DiaChiChiTiet,
                        effectiveShop.NgayTao,
                        TongSanPham = shopProductCount,
                        TongDanhGia = shopReviewCount,
                        DiemDanhGia = Math.Round(shopRatingAvg, 1)
                    } : null,
                    product.DanhMucId,
                    TenDanhMuc = product.DanhMuc?.TenDanhMuc ?? "Manga",
                    DanhMuc = product.DanhMuc != null ? new
                    {
                        product.DanhMuc.DanhMucId,
                        product.DanhMuc.TenDanhMuc
                    } : null,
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
                    product.TenNhomPhanLoai1,
                    product.TenNhomPhanLoai2,
                    BienTheSanPhams = variants,
                    product.NguongCanhBao,
                    product.SoTrang,
                    product.NamXuatBan,
                    product.KhoiLuong,
                    product.KichThuoc,
                    product.ChieuDai,
                    product.ChieuRong,
                    product.ChieuCao,
                    product.BoTruyenId,
                    BoTruyen = product.BoTruyen != null ? new
                    {
                        product.BoTruyen.BoTruyenId,
                        product.BoTruyen.TenBo,
                        product.BoTruyen.TongSoTap,
                        product.BoTruyen.TrangThaiPhatHanh
                    } : null,
                    CacTapCungBo = volumes,
                    product.TrangThai,
                    product.TrangThaiHoatDong,
                    product.NgayTao,
                    HinhAnhChinh = mainImage,
                    HinhAnh = images,
                    DanhGia = reviews,
                    BinhLuan = comments,
                    TruyenLienQuan = relatedProducts,
                    TopSanPhamShop = topShopProducts
                };

                return Ok(ApiResponse<object>.Ok(responseData, "Lấy thông tin chi tiết truyện thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2.1 GET: api/products/by-slug/{slug} (Lấy chi tiết truyện theo tên / slug)
        // ==============================================================
        [HttpGet("by-slug/{slug}")]
        public async Task<IActionResult> GetProductBySlug(string slug)
        {
            try
            {
                if (int.TryParse(slug, out int id))
                {
                    return await GetProductById(id);
                }

                var decoded = Uri.UnescapeDataString(slug).Trim();
                var clean = decoded.Replace("-", " ").Trim();

                // 1. Tìm chính xác theo tên
                var product = await _context.SanPhams
                    .Where(s => s.TrangThaiHoatDong)
                    .FirstOrDefaultAsync(s => s.TenSanPham == decoded);

                // 2. Nếu chưa thấy, tìm theo tên gần đúng (like)
                if (product == null && !string.IsNullOrWhiteSpace(clean))
                {
                    product = await _context.SanPhams
                        .Where(s => s.TrangThaiHoatDong && EF.Functions.Like(s.TenSanPham, $"%{clean}%"))
                        .OrderByDescending(s => s.SoLuongDaBan)
                        .FirstOrDefaultAsync();
                }

                if (product == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy truyện này"));
                }

                return await GetProductById(product.SanPhamId);
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. GET: api/products/bestsellers (Truyện bán chạy - U012)
        // ==============================================================
        [HttpGet("bestsellers")]
        public async Task<IActionResult> GetBestSellers([FromQuery] int limit = 10)
        {
            return await GetProducts(sort: "bestseller", limit: limit);
        }

        // ==============================================================
        // 4. GET: api/products/newest (Truyện mới - U013)
        // ==============================================================
        [HttpGet("newest")]
        public async Task<IActionResult> GetNewestProducts([FromQuery] int limit = 10)
        {
            return await GetProducts(sort: "newest", limit: limit);
        }

        // 5. POST: api/products/{id}/comments (Đã chuyển đổi sang Chat trực tiếp với Shop)
        [HttpPost("{id}/comments")]
        public async Task<IActionResult> AddComment(int id, [FromBody] AddCommentDto model)
        {
            await Task.CompletedTask;
            return BadRequest(ApiResponse<object>.Fail("Chức năng bình luận công khai đã chuyển đổi sang Chat 1-1 trực tiếp với Shop để nhận phản hồi và tư vấn nhanh nhất!"));
        }

        // ==============================================================
        // 5b. POST: api/products/{id}/report (Báo cáo vi phạm sản phẩm - Hậu kiểm)
        // ==============================================================
        [HttpPost("{id:int}/report")]
        public async Task<IActionResult> ReportProduct(int id, [FromBody] ReportProductDto model)
        {
            try
            {
                try
                {
                    await _context.Database.ExecuteSqlRawAsync("""
                        IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'BiBaoCao')
                            ALTER TABLE SanPham ADD BiBaoCao INT NOT NULL DEFAULT 0;
                        IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'LyDoBaoCao')
                            ALTER TABLE SanPham ADD LyDoBaoCao NVARCHAR(500) NULL;
                        IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'SoLanBaoCao')
                            ALTER TABLE SanPham ADD SoLanBaoCao INT NOT NULL DEFAULT 0;
                        IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NgayBaoCao')
                            ALTER TABLE SanPham ADD NgayBaoCao DATETIME2 NULL;
                    """);
                }
                catch { }

                var product = await _context.SanPhams.FindAsync(id);
                if (product == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy sản phẩm cần báo cáo"));
                }

                var reason = !string.IsNullOrWhiteSpace(model?.LyDo)
                    ? model.LyDo.Trim()
                    : !string.IsNullOrWhiteSpace(model?.Reason)
                        ? model.Reason.Trim()
                        : "Nội dung vi phạm tiêu chuẩn cộng đồng hoặc sai lệch thông tin";

                product.BiBaoCao = 1;
                product.LyDoBaoCao = reason;
                product.SoLanBaoCao += 1;
                product.NgayBaoCao = DateTime.Now;

                // Lưu vết thông báo cho Quản trị viên (Admin)
                try
                {
                    var adminUser = await _context.NguoiDungs.FirstOrDefaultAsync(u => u.VaiTro == "Admin" || u.VaiTro == "QuanTriVien");
                    if (adminUser != null)
                    {
                        var adminNotification = new ThongBao
                        {
                            NguoiDungId = adminUser.NguoiDungId,
                            TieuDe = $"[Báo cáo vi phạm] Sản phẩm #{product.SanPhamId}",
                            NoiDung = $"Người dùng vừa báo cáo sản phẩm \"{product.TenSanPham}\". Lý do: {reason}. Vui lòng hậu kiểm và ra phán quyết.",
                            LoaiThongBao = "KiemDuyet",
                            MaThamChieu = product.SanPhamId,
                            NgayTao = DateTime.Now,
                            DaDoc = false
                        };
                        _context.ThongBaos.Add(adminNotification);
                    }
                }
                catch { }

                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(new
                {
                    product.SanPhamId,
                    product.TenSanPham,
                    product.BiBaoCao,
                    product.LyDoBaoCao,
                    product.SoLanBaoCao
                }, "Báo cáo vi phạm đã được gửi đến Quản trị viên Bookora để hậu kiểm và ra phán quyết!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi gửi báo cáo vi phạm: {ex.InnerException?.Message ?? ex.Message}"));
            }
        }

        // ==============================================================
        // 6. POST: api/products (Thêm truyện mới - U072)
        // ==============================================================
        [HttpPost]
        public async Task<IActionResult> CreateProduct([FromBody] CreateProductDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.TenSanPham))
                {
                    return BadRequest(ApiResponse<object>.Fail("Tên truyện không được để trống"));
                }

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

                // Đảm bảo có Cửa hàng và Danh mục hợp lệ
                var cuaHang = await _context.CuaHangs.FindAsync(model.CuaHangId)
                    ?? await _context.CuaHangs.FirstOrDefaultAsync();
                var danhMuc = await _context.DanhMucs.FindAsync(model.DanhMucId)
                    ?? await _context.DanhMucs.FirstOrDefaultAsync();

                if (cuaHang == null || danhMuc == null)
                {
                    return BadRequest(ApiResponse<object>.Fail("Cần có ít nhất 1 Cửa hàng và 1 Danh mục trong CSDL"));
                }

                var product = new SanPham
                {
                    CuaHangId = cuaHang.CuaHangId,
                    DanhMucId = danhMuc.DanhMucId,
                    TenSanPham = model.TenSanPham.Trim(),
                    TacGia = model.TacGia?.Trim() ?? "Đang cập nhật",
                    NhaXuatBan = model.NhaXuatBan?.Trim() ?? "NXB Kim Đồng",
                    ISBN = model.ISBN?.Trim(),
                    SoTap = model.SoTap,
                    MoTa = model.MoTa?.Trim() ?? "Truyện tranh phân phối chính hãng trên hệ thống Bookora.",
                    Gia = model.Gia,
                    GiaKhuyenMai = model.GiaKhuyenMai,
                    SoLuongTon = model.SoLuongTon,
                    SoLuongDaBan = 0,
                    DoTuoi = model.DoTuoi ?? "13+",
                    NgonNgu = model.NgonNgu ?? "Tiếng Việt",
                    HinhThuc = model.HinhThuc ?? "Bìa mềm",
                    // Mặc định "DaDuyet" để truyện lập tức xuất hiện trên giao diện khách hàng (Customer)
                    TrangThai = string.IsNullOrWhiteSpace(model.TrangThai) ? "DaDuyet" : model.TrangThai,
                    TrangThaiHoatDong = true,
                    NgayTao = DateTime.Now
                };

                _context.SanPhams.Add(product);
                await _context.SaveChangesAsync();

                // Lưu hình ảnh chính vào bảng HinhAnhSanPham
                var imgUrl = !string.IsNullOrWhiteSpace(model.HinhAnhChinh)
                    ? model.HinhAnhChinh.Trim()
                    : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80";

                var hinhAnh = new HinhAnhSanPham
                {
                    SanPhamId = product.SanPhamId,
                    DuongDanAnh = imgUrl,
                    LaAnhChinh = true,
                    ThuTuHienThi = 1,
                    NgayTao = DateTime.Now
                };
                _context.HinhAnhSanPhams.Add(hinhAnh);
                await _context.SaveChangesAsync();

                // Gửi thông báo tới người theo dõi bộ truyện nếu có
                if (product.BoTruyenId.HasValue && product.BoTruyenId.Value > 0)
                {
                    await SeriesController.NotifyFollowersNewVolumeAsync(_context, product.BoTruyenId.Value, product.SanPhamId, product.TenSanPham);
                }

                var responseData = new
                {
                    product.SanPhamId,
                    product.TenSanPham,
                    product.Gia,
                    product.GiaKhuyenMai,
                    product.SoLuongTon,
                    TenCuaHang = cuaHang.TenCuaHang,
                    TenDanhMuc = danhMuc.TenDanhMuc,
                    HinhAnhChinh = imgUrl,
                    product.TrangThai,
                    product.NgayTao
                };

                return Ok(ApiResponse<object>.Ok(responseData, "Thêm truyện mới thành công!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class CreateProductDto
    {
        public int CuaHangId { get; set; } = 1;
        public int DanhMucId { get; set; } = 1;
        public string TenSanPham { get; set; } = string.Empty;
        public string? TacGia { get; set; }
        public string? NhaXuatBan { get; set; }
        public string? ISBN { get; set; }
        public int? SoTap { get; set; }
        public string? MoTa { get; set; }
        public decimal Gia { get; set; } = 35000;
        public decimal? GiaKhuyenMai { get; set; }
        public int SoLuongTon { get; set; } = 100;
        public string? DoTuoi { get; set; }
        public string? NgonNgu { get; set; }
        public string? HinhThuc { get; set; }
        public string? HinhAnhChinh { get; set; }
        public string? TrangThai { get; set; } = "DaDuyet";
    }

    public class AddCommentDto
    {
        public int NguoiDungId { get; set; } = 1;
        public string NoiDung { get; set; } = string.Empty;
    }

    public class ReportProductDto
    {
        public int? UserId { get; set; }
        public string? Reason { get; set; }
        public string? LyDo { get; set; }
        public string? ChiTiet { get; set; }
    }
}
