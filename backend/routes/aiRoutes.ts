import { Router } from 'express';
import multer from 'multer';
import { screenFoodImageQuality } from '../../ai-service/visionService';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP food photos are accepted.'));
    }
  },
});

export const aiRouter = Router();

/**
 * POST /api/ai/predict-quality
 * Accepts a user-uploaded food photo and runs AI visual freshness & packaging screening.
 */
aiRouter.post('/predict-quality', (req, res) => {
  upload.single('image')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please upload a photo of the surplus food first.' });
      return;
    }

    const foodTitle =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 120)
        : 'Surplus food batch';
    const foodCategory =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim().slice(0, 60)
        : 'Cooked Meals';

    const outcome = await screenFoodImageQuality({
      base64Image: req.file.buffer.toString('base64'),
      mimeType: req.file.mimetype,
      foodTitle,
      foodCategory,
    });

    if (outcome.ok) {
      res.json(outcome.result);
    } else {
      res.status(200).json(outcome.result);
    }
  });
});
