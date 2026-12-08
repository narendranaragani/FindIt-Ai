import { Router } from 'express';
import { FoundItemController } from '../controllers/foundItem.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const foundItemRouter = Router();

foundItemRouter.use(authenticate);

foundItemRouter.post('/', FoundItemController.create);
foundItemRouter.get('/', FoundItemController.list);
foundItemRouter.get('/:id', FoundItemController.getById);
foundItemRouter.patch('/:id', FoundItemController.update);
foundItemRouter.delete('/:id', FoundItemController.remove);

export default foundItemRouter;
