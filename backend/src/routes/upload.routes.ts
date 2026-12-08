import { Router } from 'express';
import { UploadController } from '../controllers/upload.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { uploadImagesMiddleware } from '../middleware/upload.middleware.js';

const uploadRouter = Router();

uploadRouter.use(authenticate);

uploadRouter.post('/images', uploadImagesMiddleware, UploadController.uploadImages);
uploadRouter.delete('/images', UploadController.deleteImage);

export default uploadRouter;
