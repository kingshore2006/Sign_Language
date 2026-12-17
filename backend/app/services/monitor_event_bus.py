import logging
import threading
from collections import deque
from datetime import datetime, timezone
from typing import Callable


logger = logging.getLogger(__name__)


class MonitorEventBus:
    def __init__(self, history_limit: int = 256):
        self._events = deque(maxlen=history_limit)
        self._subscribers: set[Callable[[dict], None]] = set()
        self._lock = threading.RLock()

    def subscribe(self, callback: Callable[[dict], None]) -> Callable[[], None]:
        with self._lock:
            self._subscribers.add(callback)

        def unsubscribe():
            with self._lock:
                self._subscribers.discard(callback)

        return unsubscribe

    def publish(self, event: dict) -> dict:
        message = {
            **event,
            "timestamp": event.get("timestamp") or datetime.now(timezone.utc).isoformat(),
        }
        with self._lock:
            self._events.append(message)
            subscribers = tuple(self._subscribers)

        for callback in subscribers:
            try:
                callback(message)
            except Exception:
                logger.exception("Monitor event subscriber failed")
        return message

    def recent(self) -> list[dict]:
        with self._lock:
            return list(self._events)


monitor_event_bus = MonitorEventBus()
