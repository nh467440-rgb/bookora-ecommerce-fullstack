using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    public class BienTheSanPham
    {
        [Key]
        public int BienTheId { get; set; }

        [Required]
        public int SanPhamId { get; set; }

        [StringLength(50)]
        public string? TenNhom1 { get; set; } // VD: "Tập truyện"

        [Required]
        [StringLength(100)]
        public string GiaTri1 { get; set; } = null!; // VD: "Tập 1", "Tập 2"

        [StringLength(50)]
        public string? TenNhom2 { get; set; } // VD: "Phiên bản"

        [StringLength(100)]
        public string? GiaTri2 { get; set; } // VD: "Bản thường", "Bản đặc biệt"

        [StringLength(50)]
        public string? SKU { get; set; } // Mã phân loại kho của Shop

        [StringLength(30)]
        public string? ISBN { get; set; } // Mã ISBN riêng từng tập

        [Required]
        [Column(TypeName = "decimal(18,2)")]
        public decimal Gia { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal? GiaKhuyenMai { get; set; }

        [Required]
        public int SoLuongTon { get; set; } = 0;

        [Required]
        public int SoLuongDaBan { get; set; } = 0;

        [StringLength(500)]
        public string? HinhAnh { get; set; } // Ảnh bìa riêng của tập/phiên bản này

        public int? KhoiLuong { get; set; } // Gram (tính ship)

        [StringLength(500)]
        public string? GhiChuTinhTrang { get; set; } // Ghi chú tình trạng cuốn này (quăn góc, ố nhẹ...)

        [Required]
        public bool TrangThai { get; set; } = true; // 1: Đang bán, 0: Ẩn/Ngừng bán

        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;

        // Navigation
        [ForeignKey("SanPhamId")]
        public virtual SanPham? SanPham { get; set; }
    }
}
