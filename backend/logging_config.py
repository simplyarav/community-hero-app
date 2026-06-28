import logging
import sys
import json
from datetime import datetime, timezone

class JSONFormatter(logging.Formatter):
    """Custom logging formatter outputting structured JSON logs for monitoring tools."""
    def format(self, record):
        log_entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "module": record.module,
            "func": record.funcName,
            "line": record.lineno,
        }
        
        # Merge dictionary messages directly to root keys, otherwise set as 'message'
        if isinstance(record.msg, dict):
            log_entry.update(record.msg)
        else:
            log_entry["message"] = record.getMessage()

        # Handle exceptions gracefully
        if record.exc_info:
            log_entry["exception"] = self.formatException(record.exc_info)

        # Capture any extra parameters passed in record.__dict__
        for key, val in record.__dict__.items():
            if key not in [
                "args", "asctime", "created", "exc_info", "exc_text", 
                "filename", "funcName", "levelname", "levelno", "lineno", 
                "module", "msecs", "msg", "name", "pathname", "process", 
                "processName", "relativeCreated", "stack_info", "thread", "threadName"
            ]:
                log_entry[key] = val

        return json.dumps(log_entry)

def setup_logging():
    """Configures global logging system to use JSON formatters for stdout."""
    root_logger = logging.getLogger()
    
    # Remove existing handlers
    for handler in root_logger.handlers[:]:
        root_logger.removeHandler(handler)

    # Set up console handler writing to stdout
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(JSONFormatter())
    
    root_logger.addHandler(console_handler)
    root_logger.setLevel(logging.INFO)
    
    # Specifically quiet down verbose library loggers if needed
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    logging.getLogger("uvicorn.error").setLevel(logging.INFO)

# Expose security and app loggers
setup_logging()
app_logger = logging.getLogger("communityhero.app")
security_logger = logging.getLogger("communityhero.security")
