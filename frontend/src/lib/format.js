const TZ = 'Asia/Ho_Chi_Minh';
const vnd = new Intl.NumberFormat('vi-VN');

export const formatVND = (amount) => `${vnd.format(amount ?? 0)}đ`;

export const formatDateTime = (iso) =>
  new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));

export const formatTime = (iso) =>
  new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

export const CHANNEL_LABEL = { counter: 'Tại quầy', grabfood: 'GrabFood', shopeefood: 'ShopeeFood' };
