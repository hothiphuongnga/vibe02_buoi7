'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell/AppShell';
import Modal from '@/components/Modal/Modal';
import { api } from '@/lib/api';
import { SIZE_L_SURCHARGE } from '@/lib/cart';
import { formatDateTime, formatVND } from '@/lib/format';
import styles from './products.module.css';

const ROLES = ['admin'];

export default function ProductsPage() {
  return (
    <AppShell title="Quản trị sản phẩm" roles={ROLES}>
      <ProductAdmin />
    </AppShell>
  );
}

function ProductAdmin() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null); // món đang sửa giá
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api('/products?all=1'), api('/categories')]);
      setProducts(p);
      setCategories(c);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) => (!categoryId || p.categoryId === Number(categoryId)) && (!q || p.name.toLowerCase().includes(q)),
    );
  }, [products, search, categoryId]);

  async function toggleActive(p) {
    try {
      await api(`/products/${p.id}`, { method: 'PATCH', body: { isActive: !p.isActive } });
      setNotice(`${p.name}: ${p.isActive ? 'đã ngừng bán' : 'đã mở bán lại'}`);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function done(message) {
    setEditing(null);
    setAdding(false);
    setNotice(message);
    load();
  }

  return (
    <div className="page">
      <div className={styles.toolbar}>
        <input
          className="input"
          placeholder="🔍  Tìm sản phẩm…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Tìm sản phẩm"
        />
        <select className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Danh mục">
          <option value="">Danh mục: Tất cả</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          + Thêm món
        </button>
      </div>

      {error && <p className="alert alert-error">{error}</p>}
      {notice && <p className="alert alert-success">{notice}</p>}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Tên món</th>
              <th>Danh mục</th>
              <th className="num">Giá (size M)</th>
              <th className="num">Size L</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr key={p.id} className={p.isActive ? '' : styles.inactive}>
                <td>
                  <b>{p.name}</b>
                </td>
                <td>{p.categoryName}</td>
                <td className="num">
                  <b>{formatVND(p.price)}</b>
                </td>
                <td className="num muted">{p.hasSize ? formatVND(p.price + SIZE_L_SURCHARGE) : '—'}</td>
                <td className={p.isActive ? styles.on : styles.off}>{p.isActive ? '● Đang bán' : '○ Ngừng bán'}</td>
                <td className={styles.actions}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(p)}>
                    ✎ Sửa giá
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => toggleActive(p)}>
                    {p.isActive ? 'Ngừng bán' : 'Mở bán'}
                  </button>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Không có sản phẩm phù hợp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && <PriceModal product={editing} onClose={() => setEditing(null)} onSaved={done} />}
      {adding && <AddModal categories={categories} onClose={() => setAdding(false)} onSaved={done} />}
    </div>
  );
}

function PriceModal({ product, onClose, onSaved }) {
  const [price, setPrice] = useState(String(product.price));
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const value = Number(price);
  const valid = Number.isInteger(value) && value > 0 && value !== product.price;

  useEffect(() => {
    api(`/products/${product.id}/price-history`)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [product.id]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      await api(`/products/${product.id}/price`, { method: 'PATCH', body: { price: value } });
      onSaved(`Đã đổi giá ${product.name}: ${formatVND(product.price)} → ${formatVND(value)}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal
      title={`Sửa giá — ${product.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Hủy
          </button>
          <button type="button" className="btn btn-primary" disabled={!valid || saving} onClick={save}>
            {saving ? 'Đang lưu…' : 'Lưu giá'}
          </button>
        </>
      }
    >
      <div>
        <span className="label">Giá hiện tại</span>
        <b>{formatVND(product.price)}</b>
      </div>
      <div>
        <label className="label" htmlFor="new-price">
          Giá mới {product.hasSize ? '(size M)' : ''} *
        </label>
        <input
          id="new-price"
          className="input"
          inputMode="numeric"
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
          autoFocus
        />
        {product.hasSize && valid && (
          <p className="muted">
            Size L tự tính: {formatVND(value)} + 6.000đ = <b>{formatVND(value + SIZE_L_SURCHARGE)}</b>
          </p>
        )}
      </div>
      <p className="alert alert-warn">⚠ Giá mới áp dụng cho các đơn tạo sau khi lưu. Đơn cũ giữ nguyên giá đã bán.</p>
      {error && <p className="alert alert-error">{error}</p>}
      {history.length > 0 && (
        <details>
          <summary className="muted">Lịch sử đổi giá ({history.length})</summary>
          <ul className={styles.history}>
            {history.map((h, i) => (
              <li key={i}>
                {formatDateTime(h.changedAt)}: {formatVND(h.oldPrice)} → <b>{formatVND(h.newPrice)}</b>
                {h.changedBy && ` · ${h.changedBy}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Modal>
  );
}

function AddModal({ categories, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', categoryId: categories[0]?.id ?? '', price: '', hasSize: true });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const price = Number(form.price);
  const valid = form.name.trim() && form.categoryId && Number.isInteger(price) && price > 0;

  async function save() {
    setSaving(true);
    setError('');
    try {
      const p = await api('/products', {
        method: 'POST',
        body: { name: form.name.trim(), categoryId: Number(form.categoryId), price, hasSize: form.hasSize },
      });
      onSaved(`Đã thêm món ${p.name}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Thêm món"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Hủy
          </button>
          <button type="button" className="btn btn-primary" disabled={!valid || saving} onClick={save}>
            {saving ? 'Đang lưu…' : 'Thêm món'}
          </button>
        </>
      }
    >
      <div>
        <label className="label" htmlFor="p-name">
          Tên món *
        </label>
        <input
          id="p-name"
          className="input"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          autoFocus
        />
      </div>
      <div>
        <label className="label" htmlFor="p-cat">
          Danh mục *
        </label>
        <select
          id="p-cat"
          className="select"
          value={form.categoryId}
          onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="p-price">
          Giá (size M) *
        </label>
        <input
          id="p-price"
          className="input"
          inputMode="numeric"
          value={form.price}
          onChange={(e) => setForm({ ...form, price: e.target.value.replace(/\D/g, '') })}
        />
      </div>
      <label>
        <input type="checkbox" checked={form.hasSize} onChange={(e) => setForm({ ...form, hasSize: e.target.checked })} />{' '}
        Có chọn size M/L (đồ uống)
      </label>
      {error && <p className="alert alert-error">{error}</p>}
    </Modal>
  );
}
