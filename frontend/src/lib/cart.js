// Giỏ hàng phía trình duyệt. Tổng tiền ở đây CHỈ để xem trước — server tự tính lại từ CSDL.
export const MIN_QTY = 1;
export const MAX_QTY = 50;
export const SIZE_L_SURCHARGE = 6000;

const keyOf = (productId, size) => `${productId}|${size ?? '-'}`;

export function cartReducer(state, action) {
  switch (action.type) {
    case 'add': {
      const { product } = action;
      const size = product.hasSize ? 'M' : null;
      const key = keyOf(product.id, size);
      const existing = state.find((l) => l.key === key);
      if (existing) {
        return state.map((l) => (l.key === key ? { ...l, qty: Math.min(MAX_QTY, l.qty + 1) } : l));
      }
      return [...state, { key, product, size, qty: 1 }];
    }
    case 'setSize': {
      const line = state.find((l) => l.key === action.key);
      const newKey = keyOf(line.product.id, action.size);
      const merged = state.find((l) => l.key === newKey);
      // Đổi size trùng với dòng đã có → gộp lại một dòng.
      if (merged) {
        return state
          .filter((l) => l.key !== action.key)
          .map((l) => (l.key === newKey ? { ...l, qty: Math.min(MAX_QTY, l.qty + line.qty) } : l));
      }
      return state.map((l) => (l.key === action.key ? { ...l, key: newKey, size: action.size } : l));
    }
    case 'setQty':
      return state.map((l) => (l.key === action.key ? { ...l, qty: action.qty } : l));
    case 'remove':
      return state.filter((l) => l.key !== action.key);
    case 'clear':
      return [];
    default:
      return state;
  }
}

export const isValidQty = (qty) => Number.isInteger(qty) && qty >= MIN_QTY && qty <= MAX_QTY;

export function previewTotals(lines) {
  let subtotal = 0;
  let surcharge = 0;
  let largeCups = 0;
  for (const l of lines) {
    if (!isValidQty(l.qty)) continue;
    subtotal += l.product.price * l.qty;
    if (l.size === 'L') {
      surcharge += SIZE_L_SURCHARGE * l.qty;
      largeCups += l.qty;
    }
  }
  return { subtotal, surcharge, largeCups, total: subtotal + surcharge };
}

export const linePreview = (l) => (l.product.price + (l.size === 'L' ? SIZE_L_SURCHARGE : 0)) * (l.qty || 0);
