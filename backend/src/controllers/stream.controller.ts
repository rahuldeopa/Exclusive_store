import { Request, Response } from 'express';
import { getAlbumStreamsService } from '../services/stream.service';
import { handleError, handleResponse } from '../utils/response.util';

export const getAlbumStreams = async (req: Request, res: Response) => {
  try {
    const { album, passcode } = req.body;
    const result = await getAlbumStreamsService(album, passcode);
    res.setHeader('Cache-Control', 'no-store');
    handleResponse(res, 200, 'Stream links created', result);
  } catch (error) {
    handleError(res, error);
  }
};
