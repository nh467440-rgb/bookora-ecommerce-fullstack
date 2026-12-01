using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    [Table("KyHoaHong")]
    public class KyHoaHong
    {
        [Key]
        public int KyHoaHongId { get; set; }

        [Required]
        [MaxLength(250)]
        public string TenKy { get; set; } = string.Empty;

        [Column(TypeName = "decimal(5,2)")]
        public decimal TyLeHoaHong { get; set; } = 7.5m;

        public DateTime NgayBatDau { get; set; } = DateTime.Now;

        public DateTime? NgayKetThuc { get; set; }

        [MaxLength(50)]
        public string TrangThai { get; set; } = "DangApDung"; // "DangApDung", "DaKetThuc"

        [MaxLength(500)]
        public string? GhiChu { get; set; }

        [MaxLength(100)]
        public string? NguoiTao { get; set; }

        public DateTime NgayTao { get; set; } = DateTime.Now;
    }
}
