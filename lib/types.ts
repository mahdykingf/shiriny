export type CategoryId = 'cakes' | 'pastries' | 'desserts' | 'addons'

export type ProductUnit = 'none' | 'kg' | 'count'

export type Product = {
  id: string
  name: string
  category: CategoryId
  price: number
  stock: number
  /** قیمت اصلی قبل از تخفیف (اختیاری). اگر بزرگ‌تر از price باشد، خط‌خورده نمایش داده می‌شود. */
  oldPrice?: number
  image: string
  description: string
  badge?: string
  /** واحد فروش: kg = کیلو، count = تعداد، none/خالی = بدون مقدار (نمایش داده نمی‌شود) */
  unit?: ProductUnit
  /** مقدار هر واحد فروش (مثلاً ۱ کیلو یا ۸ عدد)؛ فقط وقتی unit برابر kg یا count است */
  unitValue?: number
  /**
   * عکس‌های بعدی گالری (بعد از عکس اصلی `image`، به ترتیب نمایش).
   * فهرست کامل گالری = [image, ...gallery] و عکس اول همان «کاور» است. محصولات قدیمی بدون gallery فقط یک عکس دارند و همچنان درست نمایش داده می‌شوند.
   */
  gallery?: string[]
}

export type OptionGroup = 'base' | 'shape' | 'layers' | 'filling' | 'frosting' | 'drip' | 'topping' | 'addon'

export type BuilderOption = {
  id: string
  group: OptionGroup
  name: string
  price: number
  color: string
  /** layers: tier count; shape: round | square | rect; topping/addon: visual shape */
  meta?: string
  /** تصویر واقعی گزینه (مسیر یا لینک یا data-URL) که در کارت گزینه و پیش‌نمایش استفاده می‌شود */
  image?: string
  /** توضیح کوتاه، مثلاً وزن و تعداد نفرات برای طبقات */
  note?: string
}

export type CakeDesign = {
  base: string
  /** شکل کیک: شناسهٔ گزینه‌ای از گروه shape (گرد / مربع / مستطیل)؛ برای سفارش‌های قدیمی خالی است */
  shape: string
  layers: string
  filling: string
  frosting: string
  drip: string
  toppings: string[]
  addons: string[]
  message: string
  /** شناسهٔ ۳۲ نویسه‌ای عکس مدل آپلودشده (جدول reference_uploads)؛ فقط برای مدیر قابل مشاهده است */
  referenceId?: string
}

export type OrderStatus = 'pending' | 'baking' | 'ready' | 'shipped' | 'rejected'

/** productId برای بازگرداندن موجودی هنگام رد سفارش */
export type OrderItem = { productId?: string; name: string; qty: number; price: number }

/** ریز هزینه‌های تسویه نهایی که مدیر پس از ساخت کیک ثبت می‌کند (همه به تومان و عدد صحیح) */
export type Settlement = {
  /** هزینه پیک / ارسال */
  courier: number
  /** هزینه اضافه وزن کیک پس از ساخت */
  overweight: number
  /** تخفیف مدیر (علاوه بر تخفیف امتیاز) */
  adminDiscount: number
  note?: string
  at: string
}

/** کد تخفیف (ساخته‌شده در پنل مدیر) */
export type PromoCode = {
  /** حروف بزرگ لاتین و ارقام، ۳ تا ۲۰ نویسه */
  code: string
  kind: 'percent' | 'amount'
  /** percent: ۱ تا ۱۰۰؛ amount: تومان */
  value: number
  /** حداقل جمع سفارش (۰ = بدون شرط) */
  minOrder: number
  /** سقف تخفیف برای کد درصدی (۰ = بدون سقف) */
  maxDiscount: number
  /** حداکثر تعداد استفاده (۰ = نامحدود) */
  maxUses: number
  used: number
  /** هر شماره موبایل فقط یک‌بار */
  onePerPhone: boolean
  appliesTo: 'all' | 'standard' | 'custom'
  /** آخرین روز اعتبار (YYYY-MM-DD، تقویم تهران)؛ خالی = بدون انقضا */
  expiresAt?: string
  active: boolean
  note?: string
  /** اگر پر باشد فقط برای همین شمارهٔ موبایل معتبر است (کدهای گردونه شانس) */
  phone?: string
  createdAt: string
}

/** روش پرداخت ثبت‌شده هنگام سفارش؛ سفارش‌های قدیمی (پیش از حذف درگاه آزمایشی) این فیلد را ندارند. */
export type OrderPaymentMethod = 'wallet' | 'in_store' | 'online'

export type Order = {
  id: string
  code: string
  createdAt: string
  kind: 'standard' | 'custom'
  items: OrderItem[]
  design?: CakeDesign
  designSummary?: string[]
  subtotal: number
  /** تخفیف امتیاز وفاداری */
  discount: number
  /** کد تخفیف اعمال‌شده و مبلغ آن */
  promoCode?: string
  promoDiscount?: number
  total: number
  /** مبلغ پرداخت‌شده تا اینجا (نام قدیمی فیلد حفظ شده تا داده‌های موجود نشکنند): کیف پول ⇒ مبلغ کسرشده، پرداخت در مغازه ⇒ ۰ */
  paidOnline: number
  remaining: number
  paymentMethod?: OrderPaymentMethod
  finalBalanceSet: boolean
  /** ریز تسویه نهایی؛ تا وقتی مدیر ثبت نکند undefined است */
  settlement?: Settlement
  /** اگر پس از تسویه، مبلغ پرداخت‌شده از مبلغ نهایی بیشتر باشد (برای بازگشت وجه) */
  refundDue?: number
  /** سهمی از «پرداخت‌شده» که از کیف پول کسر شده است */
  walletUsed?: number
  /** رد سفارش: دلیلی که مدیر نوشته (به مشتری نمایش داده می‌شود)، زمان رد، و مبلغی که به کیف پول مشتری برگشته */
  rejectReason?: string
  rejectedAt?: string
  refundedToWallet?: number
  /** کد تحویل ۶ رقمی؛ هنگام «آماده» شدن سفارش ساخته می‌شود و مشتری موقع تحویل آن را می‌خواند (به‌جای نام و مشخصات) */
  handoverCode?: string
  /** زمان بازگرداندن موجودی انبار هنگام رد شدن سفارش (برای ممیزی؛ فقط یک‌بار ثبت می‌شود) */
  stockRestoredAt?: string
  status: OrderStatus
  /** سفارش کیک دارد (دستهٔ cakes یا کیک سفارشی) ⇒ حداقل یک روز کاری زمان پخت */
  hasCake?: boolean
  delivery: { method: 'delivery' | 'pickup'; date: string; address?: string }
  customer: { name: string; phone: string; /** فقط در سفارش‌های قدیمی */ city?: string }
  pointsEarned: number
  /** رضایت ثبت‌شده هنگام سفارش: پذیرش قوانین (الزامی) و موافقت با پیامک تبلیغاتی (اختیاری) */
  consent?: { terms: true; sms: boolean }
}

export type CartLine = { productId: string; qty: number }

export type User = { name: string; phone: string }

export type UserAccount = { name: string; points: number; createdAt: string; /** زمان پذیرش قوانین روی همین دستگاه */ termsAcceptedAt?: string }

/** مرجع سفارش‌های ثبت‌شده در همین دستگاه (کد پیگیری + موبایل) */
export type MyOrderRef = { code: string; phone: string }
