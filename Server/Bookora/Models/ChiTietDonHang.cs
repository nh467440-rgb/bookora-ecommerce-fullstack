using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    public class ChiTietDonHang
    {
        [Key]
        public int ChiTietDonHangId { get; set; }
        [Required]
        public int DonHangId { get; set; }
        [Required]
        public int SanPhamId { get; set; }
        public int? BienTheId { get; set; }
        [StringLength(200)]
        public string? TenBienThe { get; set; }
        [Required, StringLength(250)]
        public string TenSanPham { get; set; } = null!;
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal DonGia { get; set; }
        [Required]
        public int SoLuong { get; set; }
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal ThanhTien { get; set; }

        [ForeignKey("SanPhamId")]
        public virtual SanPham? SanPham { get; set; }

        [ForeignKey("BienTheId")]
        public virtual BienTheSanPham? BienThe { get; set; }
    }
}