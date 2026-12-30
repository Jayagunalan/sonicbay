/**
 * OpenAPI 3.0.3 specification for the SonicBay headphones-only store API.
 */

const bearerSecurity = [{ bearerAuth: [] }];

const jsonContent = (schema, example) => ({
  'application/json': {
    schema,
    ...(example !== undefined ? { example } : {}),
  },
});

const okEnvelope = (dataSchema, description = 'Success') => ({
  description,
  content: jsonContent({
    type: 'object',
    properties: {
      success: { type: 'boolean', example: true },
      message: { type: 'string' },
      data: dataSchema,
    },
  }),
});

const errResponse = (description) => ({
  description,
  content: jsonContent({ $ref: '#/components/schemas/ErrorResponse' }),
});

const idParam = (name, description) => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'string' },
});

export function buildSwaggerSpec(port = Number(process.env.PORT) || 5000) {
  return {
    openapi: '3.0.3',
    info: {
      title: 'SonicBay API',
      version: '1.0.0',
      description:
        'Headphones-only e-commerce REST API built with Express 5, Mongoose 9, and MongoDB. Use **POST /api/auth/login** or **POST /api/auth/admin/login**, copy `data.token`, and click **Authorize** to test protected endpoints.',
    },
    servers: [
      {
        url: '/',
        description: 'Current server',
      },
      ...(!process.env.VERCEL
        ? [
            {
              url: `http://localhost:${port}`,
              description: 'Local development server',
            },
          ]
        : []),
    ],
    tags: [
      { name: 'Health', description: 'Server and database health check' },
      { name: 'Auth', description: 'Registration, login, password reset, and profile' },
      { name: 'Products', description: 'Headphone catalog, search, related items, and reviews' },
      { name: 'Reviews', description: 'Customer review management' },
      { name: 'Users', description: 'Saved shipping addresses and wishlist' },
      { name: 'Cart', description: 'Authenticated user shopping cart' },
      { name: 'Coupons', description: 'Promo code validation' },
      { name: 'Orders', description: 'Order placement, history, and cancellation' },
      { name: 'Chat', description: 'Storefront AI chat assistant (LangChain.js + MongoDB Atlas Vector Search RAG)' },
      { name: 'Admin', description: 'Admin dashboard, products CRUD, orders, and user approvals' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Paste the JWT token from `/api/auth/login` or `/api/auth/admin/login`.',
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string', example: 'Validation failed' },
            errors: {
              type: 'array',
              items: { type: 'object' },
            },
          },
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            _id: { type: 'string' },
            name: { type: 'string', example: 'Maya Lin' },
            email: { type: 'string', format: 'email', example: 'maya.lin@sonicbay.io' },
            phone: { type: 'string', example: '+91 98450 50194' },
            role: { type: 'string', enum: ['customer', 'admin'] },
            approvalStatus: { type: 'string', enum: ['pending', 'approved', 'denied'], nullable: true },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        AddressInput: {
          type: 'object',
          required: ['fullName', 'street', 'city', 'state', 'pincode'],
          properties: {
            fullName: { type: 'string', example: 'Maya Lin' },
            street: { type: 'string', example: '412, 8th Cross, Indiranagar' },
            city: { type: 'string', example: 'Bengaluru' },
            state: { type: 'string', example: 'KA' },
            pincode: { type: 'string', maxLength: 10, example: '560038' },
            phone: { type: 'string', example: '+91 98450 50194' },
            label: { type: 'string', example: 'Home' },
            isDefault: { type: 'boolean', example: true },
          },
        },
        Address: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            label: { type: 'string' },
            name: { type: 'string' },
            line1: { type: 'string' },
            city: { type: 'string' },
            state: { type: 'string' },
            zip: { type: 'string' },
            phone: { type: 'string' },
            isDefault: { type: 'boolean' },
          },
        },
        Product: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            _id: { type: 'string' },
            name: { type: 'string', example: 'Sony WH-1000XM5' },
            title: { type: 'string', example: 'WH-1000XM5 Wireless Noise Canceling Over-Ear Headphones' },
            slug: { type: 'string' },
            sku: { type: 'string', example: 'SNY-XM5-BLK-BT' },
            brand: { type: 'string', example: 'Sony' },
            category: { type: 'string', example: 'Wireless ANC Over-Ear' },
            type: { type: 'string', example: 'Over-Ear' },
            connectivity: { type: 'string', example: 'Wireless' },
            connector: { type: 'string', example: 'Bluetooth 5.3 / 3.5mm' },
            features: { type: 'array', items: { type: 'string' } },
            price: { type: 'number', example: 24990 },
            mrp: { type: 'number', example: 34990 },
            stock: { type: 'integer', example: 12 },
            rating: { type: 'number', example: 4.8 },
            reviewsCount: { type: 'integer', example: 2418 },
            signature: { type: 'string', example: 'bass' },
            image: { type: 'string', example: '/images/headphone-1.png' },
            images: { type: 'array', items: { type: 'string' } },
            active: { type: 'boolean', example: true },
          },
        },
        AdminProductInput: {
          type: 'object',
          required: ['title', 'brand', 'price'],
          properties: {
            name: { type: 'string', example: 'Sony WH-1000XM6' },
            title: { type: 'string', example: 'WH-1000XM6 Wireless Noise Canceling Headphones' },
            brand: { type: 'string', example: 'Sony' },
            category: { type: 'string', example: 'Wireless ANC Over-Ear' },
            type: { type: 'string', example: 'Over-Ear' },
            connectivity: { type: 'string', example: 'Wireless' },
            connector: { type: 'string', example: 'Bluetooth 5.3 / 3.5mm' },
            soundSignature: { type: 'string', enum: ['studio', 'bass', 'gaming', 'open'], example: 'bass' },
            features: { type: 'array', items: { type: 'string' }, example: ['ANC', 'Hi-Res Audio'] },
            price: { type: 'number', minimum: 0, example: 29990 },
            mrp: { type: 'number', minimum: 0, example: 35990 },
            stock: { type: 'integer', minimum: 0, example: 15 },
            sku: { type: 'string', example: 'SNY-XM6-BLK' },
            images: { type: 'array', items: { type: 'string' }, example: ['/images/headphone-1.png'] },
            description: { type: 'string' },
            isActive: { type: 'boolean', example: true },
          },
        },
        CartLine: {
          type: 'object',
          properties: {
            itemId: { type: 'string' },
            productId: { type: 'string' },
            qty: { type: 'integer', example: 1 },
            color: { type: 'string', example: 'Matte Black' },
            connection: { type: 'string', example: 'Bluetooth 5.3 + 3.5mm' },
            variantSku: { type: 'string' },
          },
        },
        Order: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            id: { type: 'string', example: 'SB-20261229-1234' },
            userId: { type: 'string' },
            customerName: { type: 'string' },
            email: { type: 'string' },
            items: { type: 'array', items: { type: 'object' } },
            subtotal: { type: 'number' },
            discount: { type: 'number' },
            shipping: { type: 'number' },
            tax: { type: 'number' },
            total: { type: 'number' },
            status: {
              type: 'string',
              enum: ['Pending', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'],
            },
            paymentStatus: { type: 'string', enum: ['pending', 'paid', 'failed', 'refunded'] },
            payment: { type: 'string' },
            deliverySpeed: { type: 'string' },
            tracking: { type: 'string' },
            placedAt: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          tags: ['Health'],
          summary: 'API & MongoDB health check',
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                status: { type: 'string', example: 'ok' },
                environment: { type: 'string', example: 'development' },
                database: { type: 'string', example: 'connected' },
                uptime: { type: 'integer' },
                timestamp: { type: 'string', format: 'date-time' },
              },
            }),
          },
        },
      },

      /* -------------------------- Auth -------------------------- */
      '/api/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Register a new customer account (starts as pending approval)',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['name', 'email', 'password'],
              properties: {
                name: { type: 'string', example: 'Maya Lin' },
                email: { type: 'string', format: 'email', example: 'newbuyer@example.com' },
                password: { type: 'string', example: 'AudioPass2026!' },
                phone: { type: 'string', example: '+91 98450 50194' },
              },
            }),
          },
          responses: {
            201: { description: 'Account request submitted (pending admin approval)' },
            400: errResponse('Validation or password strength error'),
            409: errResponse('Email already exists'),
          },
        },
      },
      '/api/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'Sign in as a customer or admin and receive a JWT token',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['email', 'password'],
              properties: {
                email: { type: 'string', format: 'email', example: 'maya.lin@sonicbay.io' },
                password: { type: 'string', example: 'AudioPass2026!' },
              },
            }),
          },
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                user: { $ref: '#/components/schemas/User' },
                token: { type: 'string' },
              },
            }),
            401: errResponse('Invalid email or password'),
            403: errResponse('Account pending approval, denied, or disabled'),
          },
        },
      },
      '/api/auth/admin/login': {
        post: {
          tags: ['Auth'],
          summary: 'Admin-only sign in',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['email', 'password'],
              properties: {
                email: { type: 'string', format: 'email', example: 'alex.rivera@sonicbay.io' },
                password: { type: 'string', example: 'AdminPass2026!' },
              },
            }),
          },
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                user: { $ref: '#/components/schemas/User' },
                token: { type: 'string' },
              },
            }),
            401: errResponse('Invalid credentials'),
            403: errResponse('Not an approved admin account'),
          },
        },
      },
      '/api/auth/admin/register': {
        post: {
          tags: ['Auth'],
          summary: 'Request a new admin account (queued for approval)',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['name', 'email', 'password', 'phone'],
              properties: {
                name: { type: 'string', example: 'Store Manager' },
                email: { type: 'string', format: 'email', example: 'manager@sonicbay.io' },
                password: { type: 'string', example: 'AdminPass2026!' },
                phone: { type: 'string', example: '9845050194' },
              },
            }),
          },
          responses: {
            201: { description: 'Admin account request submitted' },
            400: errResponse('Validation error'),
            409: errResponse('Email already exists'),
          },
        },
      },
      '/api/auth/forgot-password': {
        post: {
          tags: ['Auth'],
          summary: 'Request a password reset email link',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['email'],
              properties: {
                email: { type: 'string', format: 'email', example: 'maya.lin@sonicbay.io' },
              },
            }),
          },
          responses: {
            200: { description: 'Generic reset confirmation returned' },
            400: errResponse('Invalid email address'),
            429: errResponse('Rate limit exceeded'),
          },
        },
      },
      '/api/auth/verify-reset-token': {
        post: {
          tags: ['Auth'],
          summary: 'Verify whether a password reset token is valid',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['token'],
              properties: {
                token: { type: 'string' },
              },
            }),
          },
          responses: {
            200: { description: 'Token is valid' },
            400: errResponse('Invalid or expired reset link'),
          },
        },
      },
      '/api/auth/reset-password': {
        post: {
          tags: ['Auth'],
          summary: 'Reset password using a single-use token',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['token', 'newPassword'],
              properties: {
                token: { type: 'string' },
                newPassword: { type: 'string', example: 'NewStrongPass2026!' },
              },
            }),
          },
          responses: {
            200: { description: 'Password updated successfully' },
            400: errResponse('Weak password or invalid/expired token'),
          },
        },
      },
      '/api/auth/me': {
        get: {
          tags: ['Auth'],
          summary: 'Get currently authenticated user profile',
          security: bearerSecurity,
          responses: {
            200: okEnvelope({ type: 'object', properties: { user: { $ref: '#/components/schemas/User' } } }),
            401: errResponse('Unauthorized'),
          },
        },
      },
      '/api/auth/profile': {
        put: {
          tags: ['Auth'],
          summary: 'Update authenticated user name or phone',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              properties: {
                name: { type: 'string', example: 'Maya Lin' },
                phone: { type: 'string', example: '+91 98450 50194' },
              },
            }),
          },
          responses: {
            200: okEnvelope({ type: 'object', properties: { user: { $ref: '#/components/schemas/User' } } }),
            401: errResponse('Unauthorized'),
          },
        },
      },

      /* -------------------------- Products -------------------------- */
      '/api/products': {
        get: {
          tags: ['Products'],
          summary: 'List and filter headphones with pagination',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Search keyword' },
            { name: 'category', in: 'query', schema: { type: 'string' }, description: 'Comma-separated categories' },
            { name: 'connectivity', in: 'query', schema: { type: 'string' }, description: 'e.g. Wireless, Wired' },
            { name: 'type', in: 'query', schema: { type: 'string' }, description: 'e.g. Over-Ear, TWS Earbuds, IEM' },
            { name: 'brand', in: 'query', schema: { type: 'string' }, description: 'Comma-separated brands' },
            { name: 'connector', in: 'query', schema: { type: 'string' }, description: 'e.g. 3.5mm TRS, USB-C Digital' },
            { name: 'feature', in: 'query', schema: { type: 'string' }, description: 'Required features' },
            { name: 'signature', in: 'query', schema: { type: 'string', enum: ['all', 'studio', 'bass', 'gaming', 'open'] } },
            { name: 'minPrice', in: 'query', schema: { type: 'number' } },
            { name: 'maxPrice', in: 'query', schema: { type: 'number' } },
            { name: 'rating', in: 'query', schema: { type: 'number' } },
            { name: 'deals', in: 'query', schema: { type: 'boolean' } },
            { name: 'sort', in: 'query', schema: { type: 'string', enum: ['featured', 'price-asc', 'price-desc', 'rating', 'newest'] } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 12, maximum: 60 } },
          ],
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                items: { type: 'array', items: { $ref: '#/components/schemas/Product' } },
                total: { type: 'integer' },
                page: { type: 'integer' },
                pages: { type: 'integer' },
                pageSize: { type: 'integer' },
              },
            }),
          },
        },
      },
      '/api/products/home': {
        get: {
          tags: ['Products'],
          summary: 'Fetch storefront homepage rows (trending, bestSellers, deals)',
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                trending: { type: 'array', items: { $ref: '#/components/schemas/Product' } },
                bestSellers: { type: 'array', items: { $ref: '#/components/schemas/Product' } },
                deals: { type: 'array', items: { $ref: '#/components/schemas/Product' } },
                total: { type: 'integer' },
              },
            }),
          },
        },
      },
      '/api/products/search/suggestions': {
        get: {
          tags: ['Products'],
          summary: 'Autocomplete search suggestions',
          parameters: [
            { name: 'q', in: 'query', required: true, schema: { type: 'string' }, example: 'Sony' },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 6, maximum: 10 } },
          ],
          responses: {
            200: okEnvelope({ type: 'array', items: { $ref: '#/components/schemas/Product' } }),
          },
        },
      },
      '/api/products/{id}': {
        get: {
          tags: ['Products'],
          summary: 'Get a headphone by Mongo ID, slug, or SKU',
          parameters: [idParam('id', 'Mongo ObjectId, slug, or SKU')],
          responses: {
            200: okEnvelope({ $ref: '#/components/schemas/Product' }),
            404: errResponse('Headphone not found'),
          },
        },
      },
      '/api/products/{id}/related': {
        get: {
          tags: ['Products'],
          summary: 'Get up to 4 related headphones',
          parameters: [idParam('id', 'Mongo ObjectId, slug, or SKU')],
          responses: {
            200: okEnvelope({ type: 'array', items: { $ref: '#/components/schemas/Product' } }),
            404: errResponse('Headphone not found'),
          },
        },
      },
      '/api/products/{id}/reviews': {
        get: {
          tags: ['Products'],
          summary: 'List reviews for a product',
          parameters: [idParam('id', 'Mongo ObjectId, slug, or SKU')],
          responses: {
            200: okEnvelope({ type: 'array', items: { type: 'object' } }),
            404: errResponse('Headphone not found'),
          },
        },
        post: {
          tags: ['Products'],
          summary: 'Submit a product review',
          security: bearerSecurity,
          parameters: [idParam('id', 'Product Mongo ObjectId')],
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['rating', 'headline', 'comment'],
              properties: {
                rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
                headline: { type: 'string', example: 'Clean mids and strong ANC' },
                comment: { type: 'string', example: 'Comfortable for long studio and travel sessions.' },
                variantLabel: { type: 'string', example: 'Matte Black' },
              },
            }),
          },
          responses: {
            201: okEnvelope({ type: 'object' }, 'Review created'),
            401: errResponse('Unauthorized'),
            422: errResponse('Validation error'),
          },
        },
      },

      /* -------------------------- Reviews -------------------------- */
      '/api/reviews/{reviewId}': {
        delete: {
          tags: ['Reviews'],
          summary: 'Delete a review (author or admin)',
          security: bearerSecurity,
          parameters: [idParam('reviewId', 'Review Mongo ObjectId')],
          responses: {
            200: okEnvelope({ type: 'object' }, 'Review deleted'),
            401: errResponse('Unauthorized'),
            403: errResponse('Forbidden'),
            404: errResponse('Review not found'),
          },
        },
      },

      /* -------------------------- Users -------------------------- */
      '/api/users/addresses': {
        get: {
          tags: ['Users'],
          summary: 'List saved shipping addresses',
          security: bearerSecurity,
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                addresses: { type: 'array', items: { $ref: '#/components/schemas/Address' } },
              },
            }),
            401: errResponse('Unauthorized'),
          },
        },
        post: {
          tags: ['Users'],
          summary: 'Add a shipping address',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: jsonContent({ $ref: '#/components/schemas/AddressInput' }),
          },
          responses: {
            201: okEnvelope(
              {
                type: 'object',
                properties: {
                  address: { $ref: '#/components/schemas/Address' },
                  addresses: { type: 'array', items: { $ref: '#/components/schemas/Address' } },
                },
              },
              'Address saved',
            ),
            401: errResponse('Unauthorized'),
            422: errResponse('Validation error'),
          },
        },
      },
      '/api/users/addresses/{addressId}': {
        put: {
          tags: ['Users'],
          summary: 'Update a saved shipping address (partial updates supported)',
          security: bearerSecurity,
          parameters: [idParam('addressId', 'Address Mongo ObjectId')],
          requestBody: {
            required: false,
            content: jsonContent({
              type: 'object',
              properties: {
                fullName: { type: 'string' },
                street: { type: 'string' },
                city: { type: 'string' },
                state: { type: 'string' },
                pincode: { type: 'string', maxLength: 10 },
                phone: { type: 'string' },
                label: { type: 'string' },
                isDefault: { type: 'boolean' },
              },
            }),
          },
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                address: { $ref: '#/components/schemas/Address' },
                addresses: { type: 'array', items: { $ref: '#/components/schemas/Address' } },
              },
            }),
            404: errResponse('Address not found'),
          },
        },
        delete: {
          tags: ['Users'],
          summary: 'Delete a saved shipping address',
          security: bearerSecurity,
          parameters: [idParam('addressId', 'Address Mongo ObjectId')],
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                removedId: { type: 'string' },
                addresses: { type: 'array', items: { $ref: '#/components/schemas/Address' } },
              },
            }),
            404: errResponse('Address not found'),
          },
        },
      },
      '/api/users/wishlist': {
        get: {
          tags: ['Users'],
          summary: 'Get user wishlist products',
          security: bearerSecurity,
          responses: {
            200: okEnvelope({ type: 'array', items: { $ref: '#/components/schemas/Product' } }),
            401: errResponse('Unauthorized'),
          },
        },
      },
      '/api/users/wishlist/{productId}': {
        post: {
          tags: ['Users'],
          summary: 'Toggle a product in the wishlist',
          security: bearerSecurity,
          parameters: [idParam('productId', 'Product Mongo ObjectId')],
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                added: { type: 'boolean' },
                wishlist: { type: 'array', items: { type: 'string' } },
              },
            }),
          },
        },
        delete: {
          tags: ['Users'],
          summary: 'Remove a product from the wishlist',
          security: bearerSecurity,
          parameters: [idParam('productId', 'Product Mongo ObjectId')],
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: { wishlist: { type: 'array', items: { type: 'string' } } },
            }),
          },
        },
      },

      /* -------------------------- Cart -------------------------- */
      '/api/cart': {
        get: {
          tags: ['Cart'],
          summary: 'Get current user shopping cart',
          security: bearerSecurity,
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                items: { type: 'array', items: { $ref: '#/components/schemas/CartLine' } },
                couponCode: { type: 'string' },
              },
            }),
          },
        },
        delete: {
          tags: ['Cart'],
          summary: 'Clear all items in the shopping cart',
          security: bearerSecurity,
          responses: { 200: okEnvelope({ type: 'object' }, 'Cart cleared') },
        },
      },
      '/api/cart/items': {
        post: {
          tags: ['Cart'],
          summary: 'Add an item to the shopping cart',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['productId'],
              properties: {
                productId: { type: 'string' },
                quantity: { type: 'integer', minimum: 1, default: 1 },
                color: { type: 'string' },
                connection: { type: 'string' },
                variantSku: { type: 'string' },
              },
            }),
          },
          responses: {
            200: okEnvelope({ type: 'object' }, 'Item added to cart'),
            422: errResponse('Validation error'),
          },
        },
      },
      '/api/cart/items/{itemId}': {
        put: {
          tags: ['Cart'],
          summary: 'Update quantity of a cart line item',
          security: bearerSecurity,
          parameters: [idParam('itemId', 'Cart item Mongo ObjectId')],
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['quantity'],
              properties: { quantity: { type: 'integer', minimum: 1, example: 2 } },
            }),
          },
          responses: { 200: okEnvelope({ type: 'object' }) },
        },
        delete: {
          tags: ['Cart'],
          summary: 'Remove a line item from the cart',
          security: bearerSecurity,
          parameters: [idParam('itemId', 'Cart item Mongo ObjectId')],
          responses: { 200: okEnvelope({ type: 'object' }) },
        },
      },

      /* -------------------------- Coupons -------------------------- */
      '/api/coupons/validate': {
        post: {
          tags: ['Coupons'],
          summary: 'Validate a promo code and compute discount',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['code'],
              properties: {
                code: { type: 'string', example: 'AUDIO10' },
                subtotal: { type: 'number', example: 24990 },
              },
            }),
          },
          responses: {
            200: okEnvelope({ type: 'object' }, 'Coupon valid'),
            400: errResponse('Invalid or unusable promo code'),
          },
        },
      },

      /* -------------------------- Orders -------------------------- */
      '/api/orders': {
        post: {
          tags: ['Orders'],
          summary: 'Place a new order (prices, tax, shipping, and stock verified server-side)',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['items'],
              properties: {
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    required: ['productId', 'qty'],
                    properties: {
                      productId: { type: 'string' },
                      qty: { type: 'integer', minimum: 1, example: 1 },
                      color: { type: 'string', example: 'Matte Black' },
                      connection: { type: 'string', example: 'Bluetooth 5.3 + 3.5mm' },
                    },
                  },
                },
                address: { $ref: '#/components/schemas/AddressInput' },
                deliverySpeed: { type: 'string', example: 'Express 1-Day Air' },
                payment: { type: 'string', example: 'Credit / Debit Card' },
                coupon: { type: 'string', example: 'AUDIO10' },
              },
            }),
          },
          responses: {
            201: okEnvelope({ $ref: '#/components/schemas/Order' }, 'Order placed'),
            409: errResponse('Insufficient stock'),
            422: errResponse('Validation error or missing shipping address'),
          },
        },
      },
      '/api/orders/my': {
        get: {
          tags: ['Orders'],
          summary: 'List orders placed by the signed-in user',
          security: bearerSecurity,
          parameters: [
            { name: 'status', in: 'query', schema: { type: 'string' }, description: 'Optional status filter' },
          ],
          responses: {
            200: okEnvelope({ type: 'array', items: { $ref: '#/components/schemas/Order' } }),
          },
        },
      },
      '/api/orders/{id}': {
        get: {
          tags: ['Orders'],
          summary: 'Get order details by Mongo ID or order number (e.g. SB-904821)',
          security: bearerSecurity,
          parameters: [idParam('id', 'Order Mongo ObjectId or orderNumber')],
          responses: {
            200: okEnvelope({ $ref: '#/components/schemas/Order' }),
            403: errResponse('Forbidden'),
            404: errResponse('Order not found'),
          },
        },
      },
      '/api/orders/{id}/cancel': {
        put: {
          tags: ['Orders'],
          summary: 'Cancel an unshipped order and restore product stock',
          security: bearerSecurity,
          parameters: [idParam('id', 'Order Mongo ObjectId or orderNumber')],
          responses: {
            200: okEnvelope({ $ref: '#/components/schemas/Order' }, 'Order cancelled'),
            400: errResponse('Order already cancelled or shipped'),
          },
        },
      },

      /* -------------------------- Chat -------------------------- */
      '/api/chat': {
        post: {
          tags: ['Chat'],
          summary: 'Send a message to the SonicBay RAG assistant (LangChain.js + MongoDB Atlas Vector Search + Google Gemini)',
          description:
            'Rate-limited proxy (20 requests per minute). Answers only from indexed public SonicBay catalog and store-help documents. Off-topic questions return a fixed refusal sentence.',
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['message', 'sessionId'],
              properties: {
                message: { type: 'string', minLength: 1, maxLength: 1000, example: 'Recommend ANC headphones under ₹15,000' },
                sessionId: { type: 'string', pattern: '^[A-Za-z0-9_-]{8,80}$', example: 'sess_12345678' },
              },
            }),
          },
          responses: {
            200: {
              description: 'Assistant reply',
              content: jsonContent({ type: 'object', properties: { reply: { type: 'string' } } }),
            },
            400: errResponse('Invalid message or sessionId'),
            429: errResponse('Rate limit exceeded'),
            500: errResponse('Assistant error'),
            503: errResponse('Chat assistant not configured or vector index not ready'),
            504: errResponse('Assistant request timed out'),
          },
        },
      },

      /* -------------------------- Admin -------------------------- */
      '/api/admin/dashboard': {
        get: {
          tags: ['Admin'],
          summary: 'Get admin KPIs, 7-day chart, low-stock alerts, and recent orders',
          security: bearerSecurity,
          responses: {
            200: okEnvelope({ type: 'object' }, 'Dashboard loaded'),
            403: errResponse('Admin access required'),
          },
        },
      },
      '/api/admin/products': {
        get: {
          tags: ['Admin'],
          summary: 'List all products (including inactive when includeInactive=true)',
          security: bearerSecurity,
          parameters: [
            { name: 'includeInactive', in: 'query', schema: { type: 'boolean', default: false } },
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 100 } },
          ],
          responses: { 200: okEnvelope({ type: 'object' }) },
        },
        post: {
          tags: ['Admin'],
          summary: 'Create a new headphone product',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: jsonContent({ $ref: '#/components/schemas/AdminProductInput' }),
          },
          responses: {
            201: okEnvelope({ $ref: '#/components/schemas/Product' }, 'Product created'),
            422: errResponse('Validation error'),
          },
        },
      },
      '/api/admin/products/{id}': {
        put: {
          tags: ['Admin'],
          summary: 'Update an existing product (partial updates supported)',
          security: bearerSecurity,
          parameters: [idParam('id', 'Product Mongo ObjectId')],
          requestBody: {
            required: false,
            content: jsonContent({
              type: 'object',
              properties: {
                name: { type: 'string' },
                title: { type: 'string' },
                brand: { type: 'string' },
                category: { type: 'string' },
                type: { type: 'string' },
                connectivity: { type: 'string' },
                connector: { type: 'string' },
                soundSignature: { type: 'string', enum: ['studio', 'bass', 'gaming', 'open'] },
                features: { type: 'array', items: { type: 'string' } },
                price: { type: 'number', minimum: 0 },
                mrp: { type: 'number', minimum: 0 },
                stock: { type: 'integer', minimum: 0 },
                sku: { type: 'string' },
                images: { type: 'array', items: { type: 'string' } },
                description: { type: 'string' },
                isActive: { type: 'boolean' },
              },
            }),
          },
          responses: {
            200: okEnvelope({ $ref: '#/components/schemas/Product' }, 'Product updated'),
            404: errResponse('Headphone not found'),
          },
        },
        delete: {
          tags: ['Admin'],
          summary: 'Delete a product and remove it from active carts',
          security: bearerSecurity,
          parameters: [idParam('id', 'Product Mongo ObjectId')],
          responses: {
            200: okEnvelope({ type: 'object', properties: { id: { type: 'string' } } }, 'Product deleted'),
            404: errResponse('Headphone not found'),
          },
        },
      },
      '/api/admin/products/{id}/toggle': {
        patch: {
          tags: ['Admin'],
          summary: 'Toggle product active visibility in storefront',
          security: bearerSecurity,
          parameters: [idParam('id', 'Product Mongo ObjectId')],
          requestBody: {
            content: jsonContent({
              type: 'object',
              properties: { isActive: { type: 'boolean' } },
            }),
          },
          responses: { 200: okEnvelope({ $ref: '#/components/schemas/Product' }) },
        },
      },
      '/api/admin/orders': {
        get: {
          tags: ['Admin'],
          summary: 'List all customer orders with filtering and search',
          security: bearerSecurity,
          parameters: [
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 100 } },
          ],
          responses: {
            200: okEnvelope({
              type: 'object',
              properties: {
                orders: { type: 'array', items: { $ref: '#/components/schemas/Order' } },
                total: { type: 'integer' },
                page: { type: 'integer' },
                pages: { type: 'integer' },
              },
            }),
          },
        },
      },
      '/api/admin/orders/{id}/status': {
        put: {
          tags: ['Admin'],
          summary: 'Update an order fulfillment status',
          security: bearerSecurity,
          parameters: [idParam('id', 'Order Mongo ObjectId')],
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['status'],
              properties: {
                status: {
                  type: 'string',
                  enum: ['Pending', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'],
                  example: 'Shipped',
                },
                note: { type: 'string', example: 'Dispatched from Bengaluru hub' },
              },
            }),
          },
          responses: { 200: okEnvelope({ $ref: '#/components/schemas/Order' }) },
        },
      },
      '/api/admin/users': {
        get: {
          tags: ['Admin'],
          summary: 'List customer & admin accounts with approval/activity filters',
          security: bearerSecurity,
          parameters: [
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'role', in: 'query', schema: { type: 'string', enum: ['all', 'customer', 'admin'] } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['all', 'pending', 'approved', 'denied'] } },
            { name: 'activity', in: 'query', schema: { type: 'string', enum: ['all', 'signed_in', 'never_signed_in'] } },
            { name: 'sort', in: 'query', schema: { type: 'string', enum: ['pending_first', 'recent_activity', 'newest', 'most_logins', 'name'] } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
          ],
          responses: { 200: okEnvelope({ type: 'object' }) },
        },
      },
      '/api/admin/users/{id}': {
        get: {
          tags: ['Admin'],
          summary: 'Get user account details, orders, and login history',
          security: bearerSecurity,
          parameters: [idParam('id', 'User Mongo ObjectId')],
          responses: {
            200: okEnvelope({ type: 'object' }),
            404: errResponse('User not found'),
          },
        },
        delete: {
          tags: ['Admin'],
          summary: 'Delete a user account',
          security: bearerSecurity,
          parameters: [idParam('id', 'User Mongo ObjectId')],
          responses: {
            200: okEnvelope({ type: 'object' }, 'Account deleted'),
            400: errResponse('Cannot delete own account or last approved admin'),
          },
        },
      },
      '/api/admin/users/{id}/approve': {
        patch: {
          tags: ['Admin'],
          summary: 'Approve a pending or denied user account',
          security: bearerSecurity,
          parameters: [idParam('id', 'User Mongo ObjectId')],
          responses: { 200: okEnvelope({ type: 'object' }, 'Account approved') },
        },
      },
      '/api/admin/users/{id}/deny': {
        patch: {
          tags: ['Admin'],
          summary: 'Deny a user account with an optional reason',
          security: bearerSecurity,
          parameters: [idParam('id', 'User Mongo ObjectId')],
          requestBody: {
            content: jsonContent({
              type: 'object',
              properties: { reason: { type: 'string', maxLength: 300, example: 'Unverified account request' } },
            }),
          },
          responses: { 200: okEnvelope({ type: 'object' }, 'Account denied') },
        },
      },
      '/api/admin/rag/reindex': {
        post: {
          tags: ['Admin'],
          summary: 'Rebuild the SonicBay RAG vector index from public catalog and store-help data',
          description:
            'Re-embeds all active products and store-help documents with Google Gemini embeddings and replaces the rag_chunks collection contents. Public catalog data only; never user, order, or secret data.',
          security: bearerSecurity,
          responses: {
            200: okEnvelope(
              {
                type: 'object',
                properties: {
                  collection: { type: 'string', example: 'rag_chunks' },
                  indexName: { type: 'string', example: 'sonicbay_vector_index' },
                  dimensions: { type: 'integer', example: 768 },
                  chunks: { type: 'integer' },
                  documents: { type: 'integer' },
                  indexStatus: { type: 'string', example: 'READY' },
                  manualDefinition: { type: 'string', nullable: true },
                  indexMessage: { type: 'string', nullable: true },
                },
              },
              'RAG index refreshed',
            ),
            401: errResponse('Unauthorized'),
            403: errResponse('Admin access required'),
            503: errResponse('Gemini API key is not configured'),
          },
        },
      },
      '/api/admin/users/{id}/role': {
        patch: {
          tags: ['Admin'],
          summary: 'Change an approved user role between customer and admin',
          security: bearerSecurity,
          parameters: [idParam('id', 'User Mongo ObjectId')],
          requestBody: {
            required: true,
            content: jsonContent({
              type: 'object',
              required: ['role'],
              properties: { role: { type: 'string', enum: ['customer', 'admin'], example: 'admin' } },
            }),
          },
          responses: { 200: okEnvelope({ type: 'object' }, 'Role updated') },
        },
      },
    },
  };
}

export default buildSwaggerSpec;
