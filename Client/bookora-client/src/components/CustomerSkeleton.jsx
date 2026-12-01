import React from 'react';

// Khung xương thẻ sản phẩm chuẩn Shopee (Product Card Skeleton)
export function ProductCardSkeleton() {
  return (
    <div className="bg-white rounded-md border border-slate-200/90 p-2 sm:p-2.5 animate-pulse flex flex-col justify-between space-y-2">
      <div className="aspect-square bg-slate-200 rounded-sm w-full"></div>
      <div className="space-y-1.5 pt-1">
        <div className="h-3.5 bg-slate-200 rounded w-4/5"></div>
        <div className="h-3.5 bg-slate-100 rounded w-3/5"></div>
      </div>
      <div className="pt-1 space-y-1">
        <div className="h-4 bg-slate-200 rounded w-1/2"></div>
        <div className="h-3 bg-slate-100 rounded w-2/3"></div>
      </div>
    </div>
  );
}

// Khung xương lưới sản phẩm (Grid of skeletons)
export function ProductGridSkeleton({ count = 8, className }) {
  return (
    <div className={className || "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4"}>
      {Array.from({ length: count }).map((_, idx) => (
        <ProductCardSkeleton key={idx} />
      ))}
    </div>
  );
}

// Khung xương chi tiết sản phẩm (Product Detail Skeleton)
export function ProductDetailSkeleton() {
  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 animate-pulse grid grid-cols-1 md:grid-cols-12 gap-8">
      {/* Left Image */}
      <div className="md:col-span-5 space-y-4">
        <div className="aspect-[3/4] bg-slate-200 rounded-2xl w-full"></div>
        <div className="flex gap-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="w-16 h-20 bg-slate-200 rounded-xl"></div>
          ))}
        </div>
      </div>

      {/* Right Info */}
      <div className="md:col-span-7 space-y-5">
        <div className="h-4 bg-slate-200 rounded w-1/4"></div>
        <div className="h-8 bg-slate-200 rounded w-3/4"></div>
        <div className="h-4 bg-slate-100 rounded w-1/3"></div>
        
        <div className="h-16 bg-slate-100 rounded-2xl w-full"></div>
        
        <div className="space-y-2 py-4 border-y border-slate-100">
          <div className="h-3 bg-slate-200 rounded w-full"></div>
          <div className="h-3 bg-slate-200 rounded w-5/6"></div>
          <div className="h-3 bg-slate-200 rounded w-4/6"></div>
        </div>

        <div className="flex gap-4 pt-4">
          <div className="h-12 bg-slate-200 rounded-xl w-32"></div>
          <div className="h-12 bg-slate-200 rounded-xl flex-1"></div>
          <div className="h-12 bg-slate-200 rounded-xl flex-1"></div>
        </div>
      </div>
    </div>
  );
}

// Khung xương thẻ đơn hàng (Order Card Skeleton)
export function OrderCardSkeleton() {
  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4 animate-pulse">
      <div className="flex justify-between items-center pb-3 border-b border-slate-100">
        <div className="h-4 bg-slate-200 rounded w-48"></div>
        <div className="h-6 bg-slate-200 rounded-full w-24"></div>
      </div>
      <div className="flex items-center gap-3">
        <div className="w-12 h-16 bg-slate-200 rounded-lg flex-shrink-0"></div>
        <div className="space-y-2 flex-1">
          <div className="h-4 bg-slate-200 rounded w-3/4"></div>
          <div className="h-3 bg-slate-100 rounded w-1/4"></div>
        </div>
        <div className="h-4 bg-slate-200 rounded w-20"></div>
      </div>
      <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
        <div className="h-5 bg-slate-200 rounded w-36"></div>
        <div className="h-8 bg-slate-200 rounded-xl w-28"></div>
      </div>
    </div>
  );
}
