using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    public class DonHang
    {
        [Key]
        public int DonHangId { get; set; }
        [Required]
        public int NguoiDungId { get; set; }
        [Required]
        public int CuaHangId { get; set; }
        public int? DiaChiId { get; set; }
        public int? MaGiamGiaId { get; set; }
        [Required, StringLength(100)]
        public string TenNguoiNhan { get; set; } = null!;
        [Required, StringLength(20)]
        public string SoDienThoaiNhan { get; set; } = null!;
        [Required, StringLength(500)]
        public string DiaChiGiaoHang { get; set; } = null!;
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal TienHang { get; set; }
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal PhiVanChuyen { get; set; }
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal TienGiam { get; set; } = 0;
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal TongTien { get; set; }
        [Required, StringLength(30)]
        public string PhuongThucThanhToan { get; set; } = null!;
        [Required, StringLength(30)]
        public string TrangThaiThanhToan { get; set; } = null!;
        [Required, StringLength(30)]
        public string TrangThaiDonHang { get; set; } = null!;
        [StringLength(500)]
        public string? GhiChu { get; set; }
        [Required]
        public DateTime NgayDat { get; set; } = DateTime.Now;
        public DateTime? NgayCapNhat { get; set; }

        [StringLength(50)]
        public string? TrangThaiQuyetToan { get; set; } = "ChuaQuyetToan";
        public DateTime? NgayGiaoHang { get; set; }
        public DateTime? NgayYeuCauQuyetToan { get; set; }
        public DateTime? NgayQuyetToan { get; set; }
        [Column(TypeName = "decimal(18,2)")]
        public decimal? SoTienQuyetToan { get; set; }
        [Column(TypeName = "decimal(5,2)")]
        public decimal? TyLeHoaHong { get; set; }
        [Column(TypeName = "decimal(18,2)")]
        public decimal? TienHoaHong { get; set; }
        public int? KyHoaHongId { get; set; }
    }
}
