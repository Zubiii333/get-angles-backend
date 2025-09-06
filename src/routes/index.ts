import { Router } from 'express';
import authRoutes from './auth';
import projectRoutes from './projects';
import fundingRoutes from './funding';
import dashboardRoutes from './dashboard';
import notificationRoutes from './notifications';

const router = Router();

// Mount auth routes
router.use('/auth', authRoutes);

// Mount project routes
router.use('/projects', projectRoutes);

// Mount funding routes
router.use('/funding', fundingRoutes);

// Mount dashboard routes
router.use('/dashboard', dashboardRoutes);

// Mount notification routes
router.use('/notifications', notificationRoutes);

// Health check for API routes
router.get('/health', (_req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'API routes are working',
    timestamp: new Date().toISOString() 
  });
});

export default router;