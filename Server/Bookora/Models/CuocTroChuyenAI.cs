using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class CuocTroChuyenAI
    {
        [Key]
        public int CuocTroChuyenAIId { get; set; }
        public int? NguoiDungId { get; set; }
        [StringLength(200)]
        public string? TieuDe { get; set; }
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
        public DateTime? NgayCapNhat { get; set; }
    }
}