const fs = require('fs');
const path = require('path');

/**
 * Appends data to a file with retry logic to handle EBUSY/EPERM resource locking on Windows.
 */
function appendFileSyncWithRetry(filePath, data, retries = 5, delay = 50) {
  try {
    fs.appendFileSync(filePath, data, 'utf8');
  } catch (error) {
    if ((error.code === 'EBUSY' || error.code === 'EPERM') && retries > 0) {
      const start = Date.now();
      while (Date.now() - start < delay) {
        // blocking delay
      }
      return appendFileSyncWithRetry(filePath, data, retries - 1, delay);
    }
    throw error;
  }
}

function createLogger(serviceName) {
  // Ensure the logs directory exists
  const logDir = path.join(__dirname, '../logs');
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }
  
  const logFile = path.join(logDir, `${serviceName}.log`);
  const errorLogFile = path.join(logDir, 'error.log');

  function log(level, message, error = null) {
    const timestamp = new Date().toISOString();
    let logMessage = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
    
    if (error) {
      logMessage += `\nError Details: ${error.stack || error.message}`;
    }
    
    logMessage += '\n';

    // ANSI Colors for Console
    const colors = {
      info: '\x1b[32m',  // Green
      warn: '\x1b[33m',  // Yellow
      error: '\x1b[31m', // Red
      reset: '\x1b[0m'
    };

    const consoleColor = colors[level.toLowerCase()] || colors.reset;
    console.log(`${colors[level.toLowerCase()] || ''}[${serviceName.toUpperCase()}] [${level.toUpperCase()}] ${message}${colors.reset}`);
    
    if (error) {
      console.error(error);
    }

    try {
      // Append to the service-specific log file
      appendFileSyncWithRetry(logFile, logMessage);
      
      // If it's an error, write to the shared error log file too
      if (level.toLowerCase() === 'error') {
        appendFileSyncWithRetry(errorLogFile, logMessage);
      }
    } catch (writeErr) {
      console.error(`Failed to write log to file: ${writeErr.message}`);
    }
  }

  return {
    info: (message) => log('info', message),
    warn: (message) => log('warn', message),
    error: (message, error) => log('error', message, error)
  };
}

module.exports = createLogger;
