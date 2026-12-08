import { Router } from 'express';
import { LostItemController } from '../controllers/lostItem.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const lostItemRouter = Router();

lostItemRouter.use(authenticate);

lostItemRouter.post('/', LostItemController.create);
lostItemRouter.get('/', LostItemController.list);
lostItemRouter.get('/:id', LostItemController.getById);
lostItemRouter.patch('/:id', LostItemController.update);
lostItemRouter.delete('/:id', LostItemController.remove);

export default lostItemRouter;
