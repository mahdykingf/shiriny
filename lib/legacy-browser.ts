// Tailwind v4 رسماً Chrome 111+ ، Safari 16.4+ و Firefox 128+ می‌خواهد (color-mix و @property).
// در مرورگرهای قدیمی (ویندوز ۷/۸، اندروید قدیمی) ظاهر سایت خراب می‌شود؛ این اسکریپت کوچک (بدون وابستگی به CSS سایت)
// تشخیص می‌دهد و یک نوار هشدار ساده نشان می‌دهد تا مشتری بداند مشکل از مرورگر است و راه‌حل دارد (مثلاً سفارش تلفنی).
export const LEGACY_BROWSER_SCRIPT = `(function(){try{
var ok=window.CSS&&CSS.supports&&CSS.supports('color','color-mix(in srgb, red, blue)')&&('registerProperty' in CSS);
if(ok)return;
document.addEventListener('DOMContentLoaded',function(){
var d=document.createElement('div');
d.setAttribute('role','alert');
d.setAttribute('dir','rtl');
d.style.cssText='position:fixed;z-index:99999;inset-inline:0;bottom:0;background:#3a2115;color:#fff;font:14px/1.9 Tahoma,Arial,sans-serif;padding:12px 16px;text-align:center';
d.innerHTML='مرورگر شما قدیمی است و ممکن است سایت درست نمایش داده نشود. لطفاً مرورگر را به‌روز کنید یا از Chrome / Firefox / Safari جدید استفاده کنید. ';
var b=document.createElement('button');
b.textContent='بستن';
b.style.cssText='margin-inline-start:12px;background:#fff;color:#3a2115;border:0;border-radius:999px;padding:2px 14px;cursor:pointer';
b.onclick=function(){d.parentNode&&d.parentNode.removeChild(d)};
d.appendChild(b);document.body.appendChild(d);
});
}catch(e){}})();`
