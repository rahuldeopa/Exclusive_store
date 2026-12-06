import { Router } from 'express';
import { getAlbumStreams } from '../controllers/stream.controller';
import { validate } from '../middleware/validate.middleware';
import { albumStreamsSchema } from '../types';

const router = Router();

router.post('/', validate(albumStreamsSchema), getAlbumStreams);

export default router;
