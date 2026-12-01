using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class TinNhanAI
    {
        [Key]
        public int TinNhanAIId { get; set; }
        [Required]
        public int CuocTroChuyenAIId { get; set; }
        [Required, StringLength(20)]
        public string LoaiNguoiGui { get; set; } = null!;
        [Required]
        public string NoiDung { get; set; } = null!;
        [Required]
        public DateTime ThoiGianGui { get; set; } = DateTime.Now;
    }
}