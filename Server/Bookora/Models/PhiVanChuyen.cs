using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    public class PhiVanChuyen
    {
        [Key]
        public int PhiVanChuyenId { get; set; }
        [Required, StringLength(100)]
        public string KhuVuc { get; set; } = null!;
        [StringLength(100)]
        public string? TinhThanh { get; set; }
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal PhiVanChuyenGia { get; set; }
        [Required]
        public bool TrangThai { get; set; } = true;
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
        public DateTime? NgayCapNhat { get; set; }
    }
}