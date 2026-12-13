import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';

const UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads');

export async function uploadPosterAsset(file: {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}): Promise<{ url: string; provider: 'cloudinary' | 'local'; note?: string }> {
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!allowedTypes.has(file.mimetype)) {
    throw new Error('UNSUPPORTED_FILE_TYPE');
  }

  if (env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret) {
    cloudinary.config({
      cloud_name: env.cloudinary.cloudName,
      api_key: env.cloudinary.apiKey,
      api_secret: env.cloudinary.apiSecret,
      secure: true,
    });

    const uploadedUrl = await new Promise<string>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'campusconnect/posters',
          resource_type: 'image',
        },
        (err, result) => {
          if (err || !result) return reject(err || new Error('Cloudinary upload failed'));
          resolve(result.secure_url);
        }
      );
      stream.end(file.buffer);
    });

    return { url: uploadedUrl, provider: 'cloudinary' };
  }

  // Fallback: store safely in local /public/uploads with sanitized extension
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
  const ext = file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg';
  const safeName = `poster_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const targetPath = path.resolve(UPLOAD_DIR, safeName);
  if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('INVALID_UPLOAD_PATH');
  }
  fs.writeFileSync(targetPath, file.buffer);

  return {
    url: `/uploads/${safeName}`,
    provider: 'local',
    note: 'Cloudinary credentials are not configured; saved locally under /uploads.',
  };
}
