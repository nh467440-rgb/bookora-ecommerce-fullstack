import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import { AlertTriangle, HelpCircle, Info, Trash2, X, MessageSquare, Check } from 'lucide-react';

const ModalContext = createContext(null);

export const ModalProvider = ({ children }) => {
  // Confirm Modal State
  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Xác nhận',
    cancelText: 'Hủy',
    type: 'danger', // 'danger' | 'warning' | 'info'
    resolve: null,
  });

  // Prompt Modal State
  const [promptState, setPromptState] = useState({
    isOpen: false,
    title: '',
    message: '',
    defaultValue: '',
    placeholder: '',
    confirmText: 'Lưu',
    cancelText: 'Hủy',
    required: false,
    resolve: null,
  });

  const [promptValue, setPromptValue] = useState('');
  const promptInputRef = useRef(null);

  // Đóng modal bằng phím ESC
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (confirmState.isOpen && confirmState.resolve) {
          confirmState.resolve(false);
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
        }
        if (promptState.isOpen && promptState.resolve) {
          promptState.resolve(null);
          setPromptState((prev) => ({ ...prev, isOpen: false }));
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmState, promptState]);

  // Tự động focus vào textarea khi prompt modal mở
  useEffect(() => {
    if (promptState.isOpen && promptInputRef.current) {
      setTimeout(() => {
        promptInputRef.current?.focus();
        promptInputRef.current?.select();
      }, 50);
    }
  }, [promptState.isOpen]);

  /**
   * Gọi Confirm Modal (Thay thế window.confirm)
   * Trả về Promise<boolean>
   */
  const confirm = useCallback(({
    title = 'Xác nhận thao tác',
    message = 'Bạn có chắc chắn muốn thực hiện hành động này?',
    confirmText = 'Đồng ý',
    cancelText = 'Hủy bỏ',
    type = 'danger',
  }) => {
    return new Promise((resolve) => {
      setConfirmState({
        isOpen: true,
        title,
        message,
        confirmText,
        cancelText,
        type,
        resolve,
      });
    });
  }, []);

  const handleConfirmClose = (result) => {
    if (confirmState.resolve) {
      confirmState.resolve(result);
    }
    setConfirmState((prev) => ({ ...prev, isOpen: false }));
  };

  /**
   * Gọi Prompt Modal (Thay thế window.prompt)
   * Trả về Promise<string | null>
   */
  const promptText = useCallback(({
    title = 'Nhập thông tin',
    message = 'Vui lòng nhập nội dung:',
    defaultValue = '',
    placeholder = 'Nhập tại đây...',
    confirmText = 'Xác nhận',
    cancelText = 'Hủy bỏ',
    required = false,
  }) => {
    setPromptValue(defaultValue || '');
    return new Promise((resolve) => {
      setPromptState({
        isOpen: true,
        title,
        message,
        defaultValue,
        placeholder,
        confirmText,
        cancelText,
        required,
        resolve,
      });
    });
  }, []);

  const handlePromptClose = (isConfirmed) => {
    if (promptState.resolve) {
      if (isConfirmed) {
        if (promptState.required && !promptValue.trim()) {
          return;
        }
        promptState.resolve(promptValue.trim());
      } else {
        promptState.resolve(null);
      }
    }
    setPromptState((prev) => ({ ...prev, isOpen: false }));
  };

  const getConfirmIcon = (type) => {
    switch (type) {
      case 'danger':
        return (
          <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
            <Trash2 className="w-6 h-6" />
          </div>
        );
      case 'warning':
        return (
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
        );
      case 'info':
      default:
        return (
          <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
            <HelpCircle className="w-6 h-6" />
          </div>
        );
    }
  };

  const getConfirmButtonStyles = (type) => {
    switch (type) {
      case 'danger':
        return 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20';
      case 'warning':
        return 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20';
      case 'info':
      default:
        return 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20';
    }
  };

  return (
    <ModalContext.Provider value={{ confirm, promptText }}>
      {children}

      {/* CONFIRM MODAL DIALOG */}
      {confirmState.isOpen && (
        <div className="fixed inset-0 z-[99990] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200 relative"
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              onClick={() => handleConfirmClose(false)}
              className="absolute top-5 right-5 p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-4">
              {getConfirmIcon(confirmState.type)}
              <div className="space-y-1.5 flex-1 pr-4">
                <h3 className="text-base font-bold text-slate-900 leading-snug">
                  {confirmState.title}
                </h3>
                <div className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                  {confirmState.message}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleConfirmClose(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold transition-all cursor-pointer"
              >
                {confirmState.cancelText}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmClose(true)}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer ${getConfirmButtonStyles(confirmState.type)}`}
              >
                {confirmState.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PROMPT MODAL DIALOG */}
      {promptState.isOpen && (
        <div className="fixed inset-0 z-[99990] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200 relative"
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              onClick={() => handlePromptClose(false)}
              className="absolute top-5 right-5 p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div className="space-y-1 flex-1 pr-4">
                <h3 className="text-base font-bold text-slate-900">
                  {promptState.title}
                </h3>
                {promptState.message && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {promptState.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <textarea
                ref={promptInputRef}
                value={promptValue}
                onChange={(e) => setPromptValue(e.target.value)}
                placeholder={promptState.placeholder}
                rows={4}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-y"
              />
              {promptState.required && !promptValue.trim() && (
                <p className="text-[11px] text-rose-500 font-medium">
                  * Vui lòng không để trống trường này
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handlePromptClose(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold transition-all cursor-pointer"
              >
                {promptState.cancelText}
              </button>
              <button
                type="button"
                onClick={() => handlePromptClose(true)}
                disabled={promptState.required && !promptValue.trim()}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all cursor-pointer"
              >
                {promptState.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </ModalContext.Provider>
  );
};

export const useConfirm = () => {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useConfirm must be used within a ModalProvider');
  }
  return context;
};

export default ModalContext;
