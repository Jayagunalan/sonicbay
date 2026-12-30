import { Router } from 'express';
import { body, param } from 'express-validator';
import validate from '../middleware/validate.js';
import { protect, requireAdmin } from '../middleware/auth.js';
import {
  approveUser,
  changeUserRole,
  createProduct,
  dashboard,
  deleteProduct,
  deleteUser,
  denyUser,
  getUser,
  listOrders,
  listProducts,
  listUsers,
  reindexRag,
  toggleProduct,
  updateOrderStatus,
  updateProduct,
} from '../controllers/adminController.js';

const router = Router();

router.use(protect, requireAdmin);

router.get('/dashboard', dashboard);
router.post('/rag/reindex', reindexRag);

router.get('/products', listProducts);
router.post(
  '/products',
  [
    body('title').trim().notEmpty().withMessage('A product title is required'),
    body('brand').trim().notEmpty().withMessage('A brand is required'),
    body('price').isFloat({ min: 0 }).withMessage('Price must be a positive INR amount'),
    body('mrp').optional().isFloat({ min: 0 }),
    body('stock').optional().isInt({ min: 0 }),
  ],
  validate,
  createProduct,
);
router.put(
  '/products/:id',
  [
    param('id').isMongoId().withMessage('Invalid product id'),
    body('price').optional().isFloat({ min: 0 }).withMessage('Price must be a positive INR amount'),
    body('mrp').optional().isFloat({ min: 0 }),
    body('stock').optional().isInt({ min: 0 }),
  ],
  validate,
  updateProduct,
);
router.delete('/products/:id', [param('id').isMongoId().withMessage('Invalid product id')], validate, deleteProduct);
router.patch('/products/:id/toggle', [param('id').isMongoId()], validate, toggleProduct);

router.get('/orders', listOrders);
router.put(
  '/orders/:id/status',
  [param('id').isMongoId().withMessage('Invalid order id'), body('status').trim().notEmpty().withMessage('Status is required')],
  validate,
  updateOrderStatus,
);

router.get('/users', listUsers);
router.get('/users/:id', getUser);
router.patch('/users/:id/role', changeUserRole);
router.patch('/users/:id/approve', approveUser);
router.patch('/users/:id/deny', denyUser);
router.delete('/users/:id', deleteUser);

export default router;
