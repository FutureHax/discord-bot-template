/**
 * Commons library - shared utilities for {{APP_TITLE}}
 * @module @{{APP_NAME}}/commons
 */

import config from './config.js';
import logger from './utils/logger.js';
import db from './db/index.js';
import redis from './redis/index.js';
import middleware from './middleware/index.js';

export { config, logger, db, redis, middleware };

export default { config, logger, db, redis, middleware };