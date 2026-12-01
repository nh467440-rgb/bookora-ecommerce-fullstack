using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class CauHinhHeThong
    {
        [Key]
        public int CauHinhId { get; set; }
        [Required, StringLength(100)]
        public string TenCauHinh { get; set; } = null!;
        [StringLength(2000)]
        public string? GiaTri { get; set; }
        [StringLength(500)]
        public string? MoTa { get; set; }
        [Required]
        public DateTime NgayCapNhat { get; set; } = DateTime.Now;
    }
}