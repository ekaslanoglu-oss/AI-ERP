import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import settings from '../../config/values.cjs';
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
export const env = settings.readEnvironment();
