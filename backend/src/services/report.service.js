import { query } from '../db.js';
import { buildOrderFilter } from '../lib/order-filter.js';

export async function getSummary(q) {
  const { where, params, from, to } = buildOrderFilter(q);
  const active = `${where} AND o.status <> 'cancelled'`;
  const [{ rows: [totals] }, { rows: byHour }] = await Promise.all([
    query(
      `SELECT count(*)::int AS order_count,
              coalesce(sum(o.total), 0)::bigint AS revenue,
              count(*) FILTER (WHERE o.channel <> 'counter')::int AS delivery_count
       FROM orders o WHERE ${active}`,
      params,
    ),
    query(
      `SELECT extract(hour FROM o.created_at AT TIME ZONE $3)::int AS hour, count(*)::int AS count
       FROM orders o WHERE ${active} GROUP BY 1 ORDER BY 1`,
      params,
    ),
  ]);
  const revenue = Number(totals.revenue);
  return {
    from,
    to,
    orderCount: totals.order_count,
    revenue,
    avgOrderValue: totals.order_count ? Math.round(revenue / totals.order_count) : 0,
    deliveryCount: totals.delivery_count,
    byHour,
  };
}
