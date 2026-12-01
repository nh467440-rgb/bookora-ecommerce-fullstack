using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    public class SuDungMaGiamGia
    {
        [Key]
        public int SuDungMaGiamGiaId { get; set; }
        [Required]
        public int MaGiamGiaId { get; set; }
        [Required]
        public int NguoiDungId { get; set; }
        [Required]
        public int DonHangId { get; set; }
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal SoTienGiam { get; set; }
        [Required]
        public DateTime ThoiGianSuDung { get; set; } = DateTime.Now;
    }
}