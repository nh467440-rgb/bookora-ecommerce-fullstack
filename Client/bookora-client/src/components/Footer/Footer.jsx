import React from 'react';
import { BookOpen, ShieldCheck, Truck, RefreshCw, Headphones, Heart, Phone, Mail, Percent } from 'lucide-react';
import { useSystemConfig } from '../../contexts/SystemConfigContext.jsx';
import styles from './Footer.module.css';

export default function Footer({ setCurrentTab }) {
  const { tenSan, slogan, hotline, email, hoaHong, freeshipMin } = useSystemConfig();

  const freeshipLabel = freeshipMin >= 1000
    ? `Freeship từ ${(freeshipMin / 1000).toLocaleString()}k`
    : `Freeship từ ${Number(freeshipMin).toLocaleString()}đ`;

  return (
    <footer className="bg-slate-900 text-slate-300 pt-14 pb-8 border-t border-slate-800">
      {/* Service Highlights */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 mb-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 p-6 rounded-2xl bg-slate-800/60 border border-slate-700/60 text-slate-300">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-orange-500/10 text-orange-400 rounded-xl">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">100% Bản Quyền</h4>
              <p className="text-xs text-slate-400 mt-0.5">Sách mới chính hãng từ NXB</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-sky-500/10 text-sky-400 rounded-xl">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">{freeshipLabel}</h4>
              <p className="text-xs text-slate-400 mt-0.5">Đơn từ {Number(freeshipMin).toLocaleString()} đ giao nhanh</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl">
              <RefreshCw className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Đổi Trả Dễ Dàng</h4>
              <p className="text-xs text-slate-400 mt-0.5">Hỗ trợ lỗi in ấn hay móp méo</p>
            </div>
          </div>
          <div
            onClick={() => setCurrentTab && setCurrentTab('contact')}
            className="flex items-center gap-3.5 cursor-pointer hover:bg-slate-800/60 p-2 rounded-2xl transition"
            title="Đến trang Liên hệ & Hỗ trợ"
          >
            <div className="p-3 bg-purple-500/10 text-purple-400 rounded-xl">
              <Headphones className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Hỗ Trợ &amp; Hotline</h4>
              <p className="text-xs text-slate-400 mt-0.5">Hotline: {hotline || '0123456789'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-9 h-9 rounded-xl bg-orange-500 flex items-center justify-center text-white font-bold">
              <BookOpen className="w-5 h-5" />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-white font-display">
              {tenSan || 'Bookora'}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed mb-4">
            {slogan || 'Nền tảng mua bán & giao lưu truyện tranh bản quyền số 1 Việt Nam'}
          </p>

          {/* Khối liên hệ hiển thị đúng Hotline & Email từ Cài đặt hệ thống */}
          <div className="space-y-2 text-xs text-slate-400 bg-slate-800/40 p-3 rounded-xl border border-slate-700/50">
            <div className="flex items-center gap-2">
              <Phone size={13} className="text-orange-400 shrink-0" />
              <span>Hotline: <strong className="text-white">{hotline || '0123456789'}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <Mail size={13} className="text-orange-400 shrink-0" />
              <span>Email: <strong className="text-white">{email || 'support@bookora.vn'}</strong></span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1 border-t border-slate-700/40">
              <Percent size={11} className="text-emerald-400 shrink-0" />
              <span>Chiết khấu sàn: <strong className="text-emerald-400">{hoaHong}%</strong></span>
            </div>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Dành Cho Bạn Đọc</h4>
          <ul className="space-y-2 text-xs text-slate-400">
            <li>
              <button onClick={() => setCurrentTab('productList')} className="hover:text-white transition-colors cursor-pointer">
                Manga Shonen &amp; Seinen
              </button>
            </li>
            <li>
              <button onClick={() => setCurrentTab('productList')} className="hover:text-white transition-colors cursor-pointer">
                Manhwa &amp; Webtoon Hàn Quốc
              </button>
            </li>
            <li>
              <button onClick={() => setCurrentTab('orderHistory')} className="hover:text-white transition-colors cursor-pointer">
                Chính sách bảo hành &amp; Đổi trả
              </button>
            </li>
            <li>
              <button onClick={() => setCurrentTab('profile')} className="hover:text-white transition-colors cursor-pointer">
                Sổ địa chỉ &amp; Điểm tích lũy
              </button>
            </li>
            <li>
              <button onClick={() => setCurrentTab('contact')} className="hover:text-orange-400 transition-colors cursor-pointer text-left">
                Liên hệ Ban Quản Trị &amp; Hỗ trợ
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Kênh Người Bán &amp; Quản Trị</h4>
          <ul className="space-y-2 text-xs text-slate-400">
            <li>
              <button onClick={() => setCurrentTab('sellerRegisterShop')} className="hover:text-orange-400 transition-colors cursor-pointer">
                Đăng ký mở Shop bán sách
              </button>
            </li>
            <li>
              <button onClick={() => setCurrentTab('sellerDashboard')} className="hover:text-orange-400 transition-colors cursor-pointer">
                Kênh Quản Lý Người Bán (Dashboard)
              </button>
            </li>
            <li>
              <button onClick={() => setCurrentTab('adminDashboard')} className="hover:text-orange-400 transition-colors cursor-pointer">
                Cổng Quản Trị Hệ Thống (Admin)
              </button>
            </li>
            <li>
              <button onClick={() => setCurrentTab('adminReviews')} className="hover:text-orange-400 transition-colors cursor-pointer">
                Kiểm duyệt đánh giá sản phẩm
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Quy Chuẩn Hoạt Động</h4>
          <p className="text-xs text-slate-400 leading-relaxed mb-3">
            {slogan || 'Nền tảng mua bán & giao lưu truyện tranh bản quyền số 1 Việt Nam.'}
          </p>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">Miễn phí ship từ {freeshipLabel}</span>
            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">Hoa hồng sàn {hoaHong}%</span>
            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">CSKH 24/7</span>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
        <p>© 2026 {tenSan || 'Bookora'}. All rights reserved.</p>
        <p className="flex items-center gap-1">
          Thiết kế với <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" /> cho độc giả Việt Nam.
        </p>
      </div>
    </footer>
  );
}
