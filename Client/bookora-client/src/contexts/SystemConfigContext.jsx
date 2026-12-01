import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api.js';

const SystemConfigContext = createContext(null);

export const DEFAULT_CONFIGS = {
  TEN_SAN: 'Bookora',
  KHAU_HIEU_TRANG_CHU: 'Nền tảng mua bán & giao lưu truyện tranh bản quyền số 1 Việt Nam',
  HOTLINE: '0123456789',
  EMAIL_LIEN_HE: 'support@bookora.vn',
  HOA_HONG_SAN: '7.5',
  FREESHIP_MIN_TOTAL: '250000',
  TU_DONG_DUYET_TRUYEN: '1',
};

export const SystemConfigProvider = ({ children }) => {
  const [configs, setConfigs] = useState(DEFAULT_CONFIGS);
  const [loading, setLoading] = useState(true);

  const fetchConfigs = useCallback(async () => {
    try {
      const res = await api.get('/admin/config');
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.Data)
        ? res.Data
        : [];

      if (list.length > 0) {
        const mapped = { ...DEFAULT_CONFIGS };
        list.forEach((item) => {
          const key = item.TenCauHinh || item.MaCauHinh;
          if (key && item.GiaTri !== undefined && item.GiaTri !== null && String(item.GiaTri).trim() !== '') {
            mapped[key] = String(item.GiaTri).trim();
          }
        });
        setConfigs(mapped);
      }
    } catch (err) {
      console.warn('Không thể tải cấu hình hệ thống từ server, sử dụng cấu hình mặc định:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConfigs();

    // Lắng nghe sự kiện cập nhật cấu hình tức thì từ trang Admin Config
    const handleConfigUpdated = (e) => {
      if (e.detail?.keyCode && e.detail?.value !== undefined) {
        setConfigs((prev) => ({
          ...prev,
          [e.detail.keyCode]: String(e.detail.value).trim(),
        }));
      }
      fetchConfigs();
    };

    window.addEventListener('bookora:system-config-updated', handleConfigUpdated);
    return () => {
      window.removeEventListener('bookora:system-config-updated', handleConfigUpdated);
    };
  }, [fetchConfigs]);

  // Cập nhật thanh tiêu đề trình duyệt (document.title) theo Tên sàn & Khẩu hiệu trang chủ
  useEffect(() => {
    const brand = configs.TEN_SAN || 'Bookora';
    const slogan = configs.KHAU_HIEU_TRANG_CHU || 'Nền tảng mua bán & giao lưu truyện tranh bản quyền số 1 Việt Nam';
    document.title = `${brand} - ${slogan}`;
  }, [configs.TEN_SAN, configs.KHAU_HIEU_TRANG_CHU]);

  const value = {
    configs,
    loading,
    refreshConfigs: fetchConfigs,
    // Getter trực tiếp theo các thông số cấu hình chuẩn:
    tenSan: configs.TEN_SAN || 'Bookora',
    slogan: configs.KHAU_HIEU_TRANG_CHU || 'Nền tảng mua bán & giao lưu truyện tranh bản quyền số 1 Việt Nam',
    hotline: configs.HOTLINE || '0123456789',
    email: configs.EMAIL_LIEN_HE || 'support@bookora.vn',
    hoaHong: Number(configs.HOA_HONG_SAN) || 7.5,
    freeshipMin: Number(configs.FREESHIP_MIN_TOTAL) || 250000,
    tuDongDuyet: configs.TU_DONG_DUYET_TRUYEN === '1',
  };

  return (
    <SystemConfigContext.Provider value={value}>
      {children}
    </SystemConfigContext.Provider>
  );
};

export const useSystemConfig = () => {
  const context = useContext(SystemConfigContext);
  if (!context) {
    return {
      configs: DEFAULT_CONFIGS,
      loading: false,
      refreshConfigs: () => {},
      tenSan: DEFAULT_CONFIGS.TEN_SAN,
      slogan: DEFAULT_CONFIGS.KHAU_HIEU_TRANG_CHU,
      hotline: DEFAULT_CONFIGS.HOTLINE,
      email: DEFAULT_CONFIGS.EMAIL_LIEN_HE,
      hoaHong: 7.5,
      freeshipMin: 250000,
      tuDongDuyet: false,
    };
  }
  return context;
};

export default SystemConfigContext;
