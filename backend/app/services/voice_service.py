"""Voice output is provided by the browser SpeechSynthesis API.

This module documents the backend-neutral boundary; no server-side audio or
hardcoded speech content is used.
"""


def voice_enabled(auto_speak: bool = True) -> bool:
    return bool(auto_speak)
