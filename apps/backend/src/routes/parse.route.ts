import { Router } from 'express';
import { parseController } from '../controllers/parse.controller';
import { parseRateLimit } from '../middleware/parse-rate-limit';
import { uploadFile } from '../middleware/upload';

const parseRouter = Router();
parseRouter.post('/api/parse', parseRateLimit, uploadFile, parseController);

export { parseRouter };
