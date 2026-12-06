// Đặc tả OpenAPI 3.0 cho CoffeePOS API. Giá trị nghiệp vụ lấy từ constants.js để tài liệu luôn khớp với code.
import {
  CHANNELS,
  MAX_PRICE,
  MAX_QTY,
  MAX_REASON_LENGTH,
  MIN_QTY,
  PAYMENT_METHODS,
  ROLES,
  SIZE_L_SURCHARGE,
  SIZES,
} from '../lib/constants.js';

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });

/** Bọc data theo định dạng response chuẩn { success, data, message }. */
const ok = (description, data) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { success: { type: 'boolean', example: true }, data, message: { type: 'string' } },
      },
    },
  },
});

const err = (description) => ({
  description,
  content: { 'application/json': { schema: ref('Error') } },
});

const E400 = err('Dữ liệu không hợp lệ');
const E401 = err('Chưa đăng nhập hoặc phiên hết hạn');
const E403 = err('Không đủ quyền');
const E404 = err('Không tìm thấy');

const json = (schema, example) => ({
  required: true,
  content: { 'application/json': { schema, ...(example && { example }) } },
});

const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } };
const dateParam = (name, description) => ({
  name,
  in: 'query',
  description: `${description} (YYYY-MM-DD, giờ Việt Nam). Mặc định: hôm nay`,
  schema: { type: 'string', format: 'date' },
});
const filterParams = [
  dateParam('from', 'Từ ngày'),
  dateParam('to', 'Đến ngày'),
  { name: 'channel', in: 'query', schema: { type: 'string', enum: CHANNELS } },
  { name: 'counter', in: 'query', schema: { type: 'integer', enum: [1, 2] } },
];

const roles = (...r) => `**Quyền:** ${r.join(', ')}`;
const codeParam = { name: 'code', in: 'path', required: true, schema: { type: 'string', example: 'CP-000001' } };
const E409 = err('Đơn không ở trạng thái chờ chuyển khoản (đã thanh toán hoặc đã huỷ)');
const reasonBody = (required, example) =>
  json(
    {
      type: 'object',
      ...(required && { required: ['reason'] }),
      properties: { reason: { type: 'string', minLength: 1, maxLength: MAX_REASON_LENGTH } },
    },
    { reason: example },
  );

export const openapiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'CoffeePOS API',
    version: '1.0.0',
    description: [
      'API bán hàng quán cà phê.',
      '',
      '**Cách thử:** gọi `POST /auth/login` trước. Server đặt cookie httpOnly `coffeepos_token`,',
      'các request sau trong trang này tự gửi kèm cookie. Có thể dùng header `Authorization: Bearer <token>` thay thế.',
      '',
      '**Luật bán hàng:**',
      `- Mỗi món ${MIN_QTY}–${MAX_QTY} ly mỗi đơn; đơn phải có ít nhất một món`,
      `- Size L cộng ${SIZE_L_SURCHARGE.toLocaleString('vi-VN')}đ mỗi ly; đồ ăn không có size`,
      '- Giá luôn do server lấy từ CSDL — mọi trường `price`/`total` client gửi lên đều bị bỏ qua',
      '- Tiền là số nguyên VND',
    ].join('\n'),
  },
  servers: [{ url: '/api' }],
  tags: [
    { name: 'Hệ thống' },
    { name: 'Xác thực' },
    { name: 'Sản phẩm' },
    { name: 'Đơn hàng' },
    { name: 'Thanh toán' },
    { name: 'Quầy pha' },
    { name: 'Báo cáo' },
  ],
  security: [{ cookieAuth: [] }, { bearerAuth: [] }],
  components: {
    securitySchemes: {
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'coffeepos_token' },
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      sepayApiKey: { type: 'apiKey', in: 'header', name: 'Authorization', description: 'Apikey <key>' },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Món #1: số lượng phải là số nguyên từ 1 đến 50' },
          errors: { type: 'array', items: { type: 'string' } },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 3 },
          username: { type: 'string', example: 'lan' },
          fullName: { type: 'string', example: 'Lan' },
          role: { type: 'string', enum: ROLES },
          counterNo: { type: 'integer', enum: [1, 2] },
        },
      },
      Category: {
        type: 'object',
        properties: { id: { type: 'integer' }, name: { type: 'string', example: 'Cà phê' } },
      },
      Product: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 2 },
          name: { type: 'string', example: 'Cà phê sữa' },
          categoryId: { type: 'integer' },
          categoryName: { type: 'string', example: 'Cà phê' },
          price: { type: 'integer', description: 'Giá size M / giá gốc (VND)', example: 29000 },
          hasSize: { type: 'boolean', description: 'false với đồ ăn' },
          isActive: { type: 'boolean' },
          imageUrl: { type: 'string', nullable: true },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      PriceHistoryEntry: {
        type: 'object',
        properties: {
          oldPrice: { type: 'integer', example: 29000 },
          newPrice: { type: 'integer', example: 32000 },
          changedAt: { type: 'string', format: 'date-time' },
          changedBy: { type: 'string', nullable: true, example: 'An (Chủ quán)' },
        },
      },
      OrderItemInput: {
        type: 'object',
        required: ['productId', 'qty'],
        properties: {
          productId: { type: 'integer', minimum: 1 },
          size: { type: 'string', enum: SIZES, nullable: true, description: 'Bỏ trống = M. Bị bỏ qua với đồ ăn' },
          qty: { type: 'integer', minimum: MIN_QTY, maximum: MAX_QTY },
        },
      },
      OrderCreate: {
        type: 'object',
        required: ['items'],
        properties: {
          channel: { type: 'string', enum: CHANNELS, default: 'counter' },
          paymentMethod: {
            type: 'string',
            enum: PAYMENT_METHODS,
            default: 'cash',
            description: '`transfer`: đơn chờ chuyển khoản, chỉ vào quầy pha sau khi nhận tiền',
          },
          items: { type: 'array', minItems: 1, maxItems: 100, items: ref('OrderItemInput') },
        },
      },
      OrderItem: {
        type: 'object',
        properties: {
          productId: { type: 'integer' },
          productName: { type: 'string', example: 'Cà phê sữa' },
          size: { type: 'string', enum: SIZES, nullable: true },
          qty: { type: 'integer', example: 2 },
          unitPrice: { type: 'integer', description: 'Giá tại thời điểm bán', example: 29000 },
          surcharge: { type: 'integer', description: 'Phụ thu mỗi ly', example: SIZE_L_SURCHARGE },
          lineTotal: { type: 'integer', example: 70000 },
        },
      },
      Order: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          code: { type: 'string', example: 'CP-000123' },
          channel: { type: 'string', enum: CHANNELS },
          counterNo: { type: 'integer', enum: [1, 2] },
          status: { type: 'string', enum: ['pending', 'done', 'cancelled'] },
          paymentMethod: { type: 'string', enum: PAYMENT_METHODS },
          paymentStatus: { type: 'string', enum: ['unpaid', 'paid'] },
          paidAt: { type: 'string', format: 'date-time', nullable: true },
          cashierName: { type: 'string', nullable: true },
          subtotal: { type: 'integer', description: 'Tổng giá gốc', example: 127000 },
          sizeSurcharge: { type: 'integer', example: 12000 },
          total: { type: 'integer', example: 139000 },
          createdAt: { type: 'string', format: 'date-time' },
          doneAt: { type: 'string', format: 'date-time', nullable: true },
          items: { type: 'array', items: ref('OrderItem') },
        },
      },
      OrderList: {
        type: 'object',
        properties: {
          page: { type: 'integer' },
          pageSize: { type: 'integer', example: 20 },
          totalRows: { type: 'integer' },
          rows: {
            type: 'array',
            items: {
              allOf: [ref('Order'), { type: 'object', properties: { itemCount: { type: 'integer' } } }],
            },
          },
        },
      },
      QueueOrder: {
        type: 'object',
        description: 'Đơn cho quầy pha — không có giá tiền',
        properties: {
          id: { type: 'integer' },
          code: { type: 'string', example: 'CP-000121' },
          channel: { type: 'string', enum: CHANNELS },
          status: { type: 'string', enum: ['pending', 'done'] },
          createdAt: { type: 'string', format: 'date-time' },
          doneAt: { type: 'string', format: 'date-time', nullable: true },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', example: 'Cà phê sữa' },
                size: { type: 'string', enum: SIZES, nullable: true },
                qty: { type: 'integer', example: 2 },
              },
            },
          },
        },
      },
      Summary: {
        type: 'object',
        properties: {
          from: { type: 'string', format: 'date' },
          to: { type: 'string', format: 'date' },
          orderCount: { type: 'integer', example: 148 },
          revenue: { type: 'integer', example: 6215000 },
          avgOrderValue: { type: 'integer', example: 41993 },
          deliveryCount: { type: 'integer', description: 'Đơn GrabFood + ShopeeFood', example: 37 },
          byHour: {
            type: 'array',
            items: { type: 'object', properties: { hour: { type: 'integer' }, count: { type: 'integer' } } },
          },
          byPaymentMethod: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                method: { type: 'string', enum: PAYMENT_METHODS },
                count: { type: 'integer' },
                revenue: { type: 'integer' },
              },
            },
          },
        },
      },
      Payment: {
        type: 'object',
        properties: {
          code: { type: 'string', example: 'CP-000123' },
          status: { type: 'string', enum: ['pending', 'done', 'cancelled'] },
          paymentMethod: { type: 'string', enum: PAYMENT_METHODS },
          paymentStatus: { type: 'string', enum: ['unpaid', 'paid'] },
          paidAt: { type: 'string', format: 'date-time', nullable: true },
          total: { type: 'integer', example: 64000 },
          qr: {
            type: 'object',
            nullable: true,
            description: 'Chỉ có khi đơn đang chờ chuyển khoản',
            properties: {
              imageUrl: { type: 'string', example: 'https://img.vietqr.io/image/ACB-0000000001-compact2.png?amount=64000&addInfo=CP000123' },
              bankCode: { type: 'string', example: 'ACB' },
              accountNo: { type: 'string' },
              accountName: { type: 'string' },
              amount: { type: 'integer', example: 64000 },
              content: { type: 'string', description: 'Nội dung chuyển khoản', example: 'CP000123' },
            },
          },
        },
      },
      SepayWebhook: {
        type: 'object',
        required: ['id', 'transferType', 'transferAmount'],
        properties: {
          id: { type: 'integer', example: 92704 },
          gateway: { type: 'string', example: 'ACB' },
          transactionDate: { type: 'string', example: '2026-12-06 14:02:37', description: 'Giờ Việt Nam' },
          accountNumber: { type: 'string' },
          code: { type: 'string', nullable: true, example: 'CP000123' },
          content: { type: 'string', example: 'CP000123 chuyen tien' },
          transferType: { type: 'string', enum: ['in', 'out'] },
          transferAmount: { type: 'integer', example: 64000 },
          referenceCode: { type: 'string' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Hệ thống'],
        summary: 'Kiểm tra API và kết nối CSDL',
        security: [],
        responses: {
          200: ok('Hoạt động bình thường', {
            type: 'object',
            properties: { status: { type: 'string', example: 'ok' }, db: { type: 'string', example: 'ok' } },
          }),
          503: err('Mất kết nối CSDL'),
        },
      },
    },

    '/auth/login': {
      post: {
        tags: ['Xác thực'],
        summary: 'Đăng nhập',
        description: 'Đặt cookie httpOnly `coffeepos_token` (JWT, hết hạn sau 12 giờ).',
        security: [],
        requestBody: json(
          {
            type: 'object',
            required: ['username', 'password'],
            properties: {
              username: { type: 'string' },
              password: { type: 'string', format: 'password' },
              counterNo: { type: 'integer', enum: [1, 2], default: 1 },
            },
          },
          { username: 'lan', password: '<DEMO_PASSWORD>', counterNo: 1 },
        ),
        responses: {
          200: ok('Đăng nhập thành công', { type: 'object', properties: { user: ref('User') } }),
          400: E400,
          401: err('Sai tên đăng nhập hoặc mật khẩu'),
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Xác thực'],
        summary: 'Đăng xuất (xóa cookie)',
        security: [],
        responses: { 200: ok('Đã đăng xuất') },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Xác thực'],
        summary: 'Người dùng hiện tại',
        responses: { 200: ok('OK', { type: 'object', properties: { user: ref('User') } }), 401: E401 },
      },
    },

    '/categories': {
      get: {
        tags: ['Sản phẩm'],
        summary: 'Danh mục món',
        responses: { 200: ok('OK', { type: 'array', items: ref('Category') }), 401: E401 },
      },
    },
    '/products': {
      get: {
        tags: ['Sản phẩm'],
        summary: 'Danh sách món',
        description: 'Mặc định chỉ món đang bán. `all=1` (chỉ admin) lấy cả món ngừng bán.',
        parameters: [{ name: 'all', in: 'query', schema: { type: 'string', enum: ['1'] } }],
        responses: { 200: ok('OK', { type: 'array', items: ref('Product') }), 401: E401 },
      },
      post: {
        tags: ['Sản phẩm'],
        summary: 'Thêm món',
        description: roles('admin'),
        requestBody: json(
          {
            type: 'object',
            required: ['name', 'categoryId', 'price'],
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 100 },
              categoryId: { type: 'integer' },
              price: { type: 'integer', minimum: 1, maximum: MAX_PRICE },
              hasSize: { type: 'boolean', default: true },
            },
          },
          { name: 'Bạc xỉu đá xay', categoryId: 3, price: 45000, hasSize: true },
        ),
        responses: {
          201: ok('Đã thêm món', ref('Product')),
          400: E400,
          401: E401,
          403: E403,
          409: err('Tên món đã tồn tại'),
        },
      },
    },
    '/products/{id}': {
      patch: {
        tags: ['Sản phẩm'],
        summary: 'Sửa thông tin món (không gồm giá)',
        description: `${roles('admin')}. Đổi giá dùng \`PATCH /products/{id}/price\` để có lịch sử.`,
        parameters: [idParam],
        requestBody: json(
          {
            type: 'object',
            properties: {
              name: { type: 'string' },
              categoryId: { type: 'integer' },
              hasSize: { type: 'boolean' },
              isActive: { type: 'boolean' },
            },
          },
          { isActive: false },
        ),
        responses: { 200: ok('Đã cập nhật', ref('Product')), 400: E400, 401: E401, 403: E403, 404: E404 },
      },
    },
    '/products/{id}/price': {
      patch: {
        tags: ['Sản phẩm'],
        summary: 'Đổi giá bán',
        description: `${roles('admin')}. Ghi \`price_history\`. Đơn đã bán giữ nguyên giá cũ.`,
        parameters: [idParam],
        requestBody: json(
          {
            type: 'object',
            required: ['price'],
            properties: { price: { type: 'integer', minimum: 1, maximum: MAX_PRICE } },
          },
          { price: 32000 },
        ),
        responses: {
          200: ok('Đã cập nhật giá', ref('Product')),
          400: err('Giá không hợp lệ hoặc trùng giá hiện tại'),
          401: E401,
          403: E403,
          404: E404,
        },
      },
    },
    '/products/{id}/price-history': {
      get: {
        tags: ['Sản phẩm'],
        summary: 'Lịch sử đổi giá (50 lần gần nhất)',
        description: roles('admin'),
        parameters: [idParam],
        responses: { 200: ok('OK', { type: 'array', items: ref('PriceHistoryEntry') }), 401: E401, 403: E403 },
      },
    },

    '/orders': {
      post: {
        tags: ['Đơn hàng'],
        summary: 'Tạo đơn (Thanh toán)',
        description: [
          roles('cashier', 'manager', 'admin'),
          '',
          'Chỉ gửi `productId`, `size`, `qty`. Server tra giá trong CSDL, cộng phụ thu size L, sinh mã `CP-xxxxxx`.',
          'Dòng trùng món + size được gộp; tổng sau gộp vẫn phải ≤ 50 ly.',
        ].join('\n'),
        requestBody: json(ref('OrderCreate'), {
          channel: 'counter',
          items: [
            { productId: 2, size: 'L', qty: 2 },
            { productId: 6, size: 'M', qty: 1 },
            { productId: 10, qty: 1 },
          ],
        }),
        responses: {
          201: ok('Tạo đơn thành công', ref('Order')),
          400: err('Đơn rỗng, qty ngoài 1–50, size sai, món không tồn tại hoặc ngừng bán'),
          401: E401,
          403: err('Pha chế không được tạo đơn'),
        },
      },
      get: {
        tags: ['Đơn hàng'],
        summary: 'Lịch sử đơn (20 đơn/trang)',
        description: roles('manager', 'admin'),
        parameters: [...filterParams, { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } }],
        responses: { 200: ok('OK', ref('OrderList')), 400: E400, 401: E401, 403: E403 },
      },
    },
    '/orders/{code}': {
      get: {
        tags: ['Đơn hàng'],
        summary: 'Chi tiết đơn / hóa đơn',
        description: roles('cashier', 'manager', 'admin'),
        parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string', example: 'CP-000001' } }],
        responses: { 200: ok('OK', ref('Order')), 401: E401, 403: E403, 404: E404 },
      },
    },
    '/orders/{code}/payment': {
      get: {
        tags: ['Thanh toán'],
        summary: 'Trạng thái thanh toán + mã VietQR',
        description: `${roles('cashier', 'manager', 'admin')}. Màn thu ngân gọi định kỳ để biết khách đã chuyển khoản chưa.`,
        parameters: [codeParam],
        responses: { 200: ok('OK', ref('Payment')), 401: E401, 403: E403, 404: E404 },
      },
    },
    '/orders/{code}/payment/confirm': {
      post: {
        tags: ['Thanh toán'],
        summary: 'Xác nhận đã nhận tiền thủ công',
        description: `${roles('manager', 'admin')}. Dùng khi webhook trễ hoặc khách chuyển sai số tiền. Ghi log lý do.`,
        parameters: [codeParam],
        requestBody: reasonBody(true, 'Đã kiểm tra sao kê ACB, khách chuyển đủ'),
        responses: { 200: ok('Đã xác nhận', ref('Payment')), 400: E400, 401: E401, 403: E403, 404: E404, 409: E409 },
      },
    },
    '/orders/{code}/payment/cash': {
      post: {
        tags: ['Thanh toán'],
        summary: 'Đổi sang tiền mặt',
        description: `${roles('cashier', 'manager', 'admin')}. Khách trả tiền mặt thay vì chuyển khoản. Ghi log.`,
        parameters: [codeParam],
        requestBody: { ...reasonBody(false, 'Khách trả tiền mặt'), required: false },
        responses: { 200: ok('Đã đổi', ref('Payment')), 400: E400, 401: E401, 403: E403, 404: E404, 409: E409 },
      },
    },
    '/orders/{code}/payment/cancel': {
      post: {
        tags: ['Thanh toán'],
        summary: 'Huỷ đơn đang chờ chuyển khoản',
        description: `${roles('cashier', 'manager', 'admin')}. Chỉ huỷ được đơn chưa thanh toán. Ghi log lý do.`,
        parameters: [codeParam],
        requestBody: reasonBody(true, 'Khách đổi ý không mua'),
        responses: { 200: ok('Đã huỷ', ref('Payment')), 400: E400, 401: E401, 403: E403, 404: E404, 409: E409 },
      },
    },
    '/payments/sepay/webhook': {
      post: {
        tags: ['Thanh toán'],
        summary: 'Webhook SePay báo giao dịch',
        description: [
          'Do SePay gọi, xác thực bằng header `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>`.',
          'Chỉ tự xác nhận khi đúng tài khoản nhận, nội dung chứa mã đơn và **đúng số tiền**.',
          'Gửi lại cùng `id` sẽ không ghi nhận lần hai.',
        ].join('\n'),
        security: [{ sepayApiKey: [] }],
        requestBody: json(ref('SepayWebhook')),
        responses: {
          200: ok('Đã nhận', {
            type: 'object',
            properties: {
              duplicate: { type: 'boolean' },
              result: { type: 'string', enum: ['matched', 'amount_mismatch', 'already_paid', 'unmatched', 'ignored'] },
              orderCode: { type: 'string', nullable: true },
            },
          }),
          400: E400,
          401: err('Sai API key'),
          503: err('Server chưa cấu hình API key'),
        },
      },
    },
    '/orders/queue': {
      get: {
        tags: ['Quầy pha'],
        summary: 'Đơn cho quầy pha (chỉ đơn đã thanh toán)',
        description: `${roles('barista', 'manager', 'admin')}. \`pending\`: cũ nhất trước. \`done\`: đã xong trong hôm nay.`,
        parameters: [{ name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'done'], default: 'pending' } }],
        responses: {
          200: ok('OK', {
            type: 'object',
            properties: {
              counts: {
                type: 'object',
                properties: { pending: { type: 'integer' }, done: { type: 'integer' } },
              },
              orders: { type: 'array', items: ref('QueueOrder') },
            },
          }),
          400: E400,
          401: E401,
          403: E403,
        },
      },
    },
    '/orders/{id}/status': {
      patch: {
        tags: ['Quầy pha'],
        summary: 'Đánh dấu đã pha xong',
        description: roles('barista', 'manager', 'admin'),
        parameters: [idParam],
        responses: {
          200: ok('Đã pha xong', {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              code: { type: 'string' },
              status: { type: 'string', example: 'done' },
              doneAt: { type: 'string', format: 'date-time' },
            },
          }),
          400: E400,
          401: E401,
          403: E403,
          404: E404,
          409: err('Đơn đã được xử lý trước đó'),
        },
      },
    },

    '/reports/summary': {
      get: {
        tags: ['Báo cáo'],
        summary: 'Tổng hợp doanh thu',
        description: `${roles('manager', 'admin')}. Chỉ tính đơn đã thanh toán, không tính đơn đã hủy.`,
        parameters: filterParams,
        responses: { 200: ok('OK', ref('Summary')), 400: E400, 401: E401, 403: E403 },
      },
    },
  },
};
