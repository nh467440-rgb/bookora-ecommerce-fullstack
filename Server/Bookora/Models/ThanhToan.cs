using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    public class ThanhToan
    {
        [Key]
        public int ThanhToanId { get; set; }
        [Required]
        public int DonHangId { get; set; }
        [Required, StringLength(30)]
        public string PhuongThuc { get; set; } = null!;
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal SoTien { get; set; }
        [Required, StringLength(30)]
        public string TrangThai { get; set; } = null!;
        [StringLength(100)]
        public string? MaGiaoDich { get; set; }
        public DateTime? ThoiGianThanhToan { get; set; }
        [StringLength(500)]
        public string? GhiChu { get; set; }
    }
}
